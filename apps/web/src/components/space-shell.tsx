"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import {
  AUTH_CHANGED_EVENT,
  fetchMeState,
  saveUserSnapshot,
  switchContext,
  type CurrentUser,
  type UserSnapshot,
} from "@/lib/auth";
import { directEntry, needsOrganizationPicker, organizationPickerHref, roleGroups } from "@/lib/role-groups";
import { fetchInstructorOverview } from "@/lib/learning";
import {
  PENDING_REVIEWS_EVENT,
  TEACHING_SECTIONS,
  TEACHING_SECTION_EVENT,
  isTeachingSection,
  selectTeachingSection,
  teachingSectionFromLocation,
  teachingSectionHref,
  type TeachingSection,
} from "@/lib/space-sections";
import { AccountMenu } from "./account-menu";
import { Toast } from "./feedback";
import {
  ArrowLeftIcon,
  BookIcon,
  BuildingIcon,
  ChartIcon,
  ChevronDownIcon,
  FileIcon,
  GraduationIcon,
  UsersIcon,
} from "./icons";
import { LanguageSwitcher } from "./language-switcher";
import { QuickSearch, type QuickSearchItem } from "./quick-search";
import { RoleIcon, contextRoleKey, isRoleKey, roleDashboardHref, type RoleKey } from "./role-avatar";

/** Role spaces a user can open; the common personal page is not a menu entry. */
export function heldRoleSpaces(user: CurrentUser): RoleKey[] {
  return roleGroups(user)
    .map((group) => group.role)
    .filter((role) => role !== "personal");
}

function spaceRoleFromPath(pathname: string): RoleKey {
  const segment = pathname.split("/")[2];
  return segment && isRoleKey(segment) ? segment : "personal";
}

// Flat instructor sidebar (Bước 5), in this order, no groups:
// Tổng quan / Khóa học / Lớp học / Bài tập / Chấm bài (pending badge).
const TEACHING_SECTION_ICONS: Record<TeachingSection, ReactNode> = {
  overview: <ChartIcon className="h-5 w-5 shrink-0" />,
  queue: <GraduationIcon className="h-5 w-5 shrink-0" />,
  classes: <UsersIcon className="h-5 w-5 shrink-0" />,
  assignments: <FileIcon className="h-5 w-5 shrink-0" />,
  courses: <BookIcon className="h-5 w-5 shrink-0" />,
};

/**
 * Protected layout (docs/UI_GUIDELINES.md, Layout layers): role-only
 * management spaces under /me/{role}. Alibaba-style centered frame:
 * sidebar and content share one max-width container on the mist
 * background — the sidebar never hugs the viewport edge while narrow
 * content floats in the middle. Exactly ONE sidebar, sticky inside
 * the container so navigation never drifts away; grouped menus open
 * as flyout panels to the right on hover/click instead of expanding
 * downward and pushing content. The flyout holds the role spaces
 * (Không gian của tôi); the teaching/organization sections are a
 * flat list under it — Tổng quan, Khóa học, Lớp học, Bài tập,
 * Chấm bài with a pending badge — with no groups and no Chuyển vai trò
 * entry (role switching lives in the avatar menu only). On mobile the
 * sidebar becomes a horizontal scrolling menu row. No second inner
 * sidebar and no title topbar repeating what the sidebar already
 * names; the slim top strip carries only language + account actions.
 * Organization scope comes from the acting context chosen in the
 * switcher and is shown once, in the identity block.
 *
 * The role/organization switcher (/me/switch...) belongs to none of
 * the layers: it renders standalone, a centered chooser card with no
 * sidebar and no header, like an account chooser.
 *
 * Không gian Brewrise (the common space, /me) is fully separate from
 * the role spaces: its own light top-bar layout, menu, and navigation
 * around an overview dashboard — never the navy sidebar shell — so
 * the common dashboard can never be mistaken for a role workspace.
 */
export function SpaceShell({
  initialSnapshot = null,
  sessionHint = false,
  children,
}: {
  initialSnapshot?: UserSnapshot | null;
  sessionHint?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("dashboard");
  const nav = useTranslations("nav");
  const learning = useTranslations("learning");
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [toast, setToast] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [section, setSection] = useState<TeachingSection>("overview");
  const [pendingReviews, setPendingReviews] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      fetchMeState()
        .then((result) => {
          if (!cancelled && result.status === "user") setUser(result.user);
        })
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener(AUTH_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, refresh);
    };
  }, [pathname]);

  // Keep the sidebar's active teaching section in sync with the URL
  // (deep links, Back) and with same-page section clicks.
  useEffect(() => {
    setSection(teachingSectionFromLocation());
    const onSection = (event: Event) => {
      const detail = (event as CustomEvent<TeachingSection>).detail;
      if (isTeachingSection(detail)) setSection(detail);
    };
    const onPop = () => setSection(teachingSectionFromLocation());
    window.addEventListener(TEACHING_SECTION_EVENT, onSection);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener(TEACHING_SECTION_EVENT, onSection);
      window.removeEventListener("popstate", onPop);
    };
  }, [pathname]);

  // Pending-grading badge on Chấm bài; re-read after each review.
  useEffect(() => {
    if (!/^\/me\/(instructor|organization_admin)(\/|$)/.test(pathname)) {
      setPendingReviews(null);
      return;
    }
    let cancelled = false;
    const refresh = () => {
      fetchInstructorOverview()
        .then((data) => {
          if (!cancelled) setPendingReviews(data.counts?.pending_reviews ?? data.todo?.counts?.pending_reviews ?? null);
        })
        .catch(() => {
          if (!cancelled) setPendingReviews(null);
        });
    };
    refresh();
    window.addEventListener(PENDING_REVIEWS_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(PENDING_REVIEWS_EVENT, refresh);
    };
  }, [pathname]);

  // Standalone switcher: no sidebar, no header — a centered card only.
  if (pathname === "/me/switch" || pathname.startsWith("/me/switch/")) {
    return (
      <div className="grid min-h-dvh place-items-center bg-mist px-3 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6">
        <div className="w-full max-w-xl rounded-[2rem] bg-white p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy font-heading text-lg font-bold text-white">
              Br
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-brand" />
            </span>
            <span className="font-heading text-base font-bold text-ink">{nav("dashboard")}</span>
          </div>
          {children}
        </div>
      </div>
    );
  }

  // Common space (/me): distinct light top-bar layout + own menu.
  if (pathname === "/me") {
    const commonNav = [
      { href: "/me", label: t("commonOverview"), active: true },
      { href: "/learning", label: nav("learning"), active: false },
      { href: "/projects", label: nav("projects"), active: false },
      { href: "/me/switch", label: nav("switchRole"), active: false },
    ];
    return (
      <div className="min-h-dvh bg-mist">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur">
          <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center gap-3 px-3 py-2 sm:px-6">
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-navy font-heading text-lg font-bold text-white">
                Br
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-brand" />
              </span>
              <span className="hidden font-heading text-base font-bold text-ink sm:block">{nav("dashboard")}</span>
            </Link>
            <nav aria-label={nav("dashboard")} className="scroll-area flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-2">
              {commonNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${
                    item.active ? "bg-navy text-white" : "text-navy hover:bg-mist"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <QuickSearch
              className="hidden w-64 shrink-0 lg:block xl:w-80"
              items={commonNav.map((item) => ({ label: item.label, href: item.href }))}
            />
            <span className="hidden shrink-0 md:block">
              <LanguageSwitcher compact />
            </span>
            <AccountMenu initialSnapshot={initialSnapshot} sessionHint={sessionHint} />
          </div>
        </header>
        <div className="pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    );
  }

  const routeRole = spaceRoleFromPath(pathname);
  const actingRole = user ? contextRoleKey(user.acting_context) : initialSnapshot ? contextRoleKey(initialSnapshot.acting_context) : "personal";
  const actingOrgName =
    user?.acting_context.type === "organization"
      ? user.organization_memberships.find(
          (item) =>
            item.organization_id === (user.acting_context as { organization_id: number }).organization_id &&
            item.membership_role === (user.acting_context as { membership_role: string }).membership_role,
        )?.organization.name
      : undefined;
  const spaces = user ? heldRoleSpaces(user) : actingRole !== "personal" ? [actingRole] : [];
  const displayName = user?.name ?? initialSnapshot?.name;
  const inTeachingSpace = routeRole === "instructor" || routeRole === "organization_admin";

  async function openSpace(role: RoleKey) {
    if (!user || busy) {
      router.push(roleDashboardHref(role));
      return;
    }
    const group = roleGroups(user).find((item) => item.role === role);
    if (!group) return;
    if (needsOrganizationPicker(group)) {
      // Already working in one of this role's organizations: open that
      // organization's space directly; otherwise choose in the picker.
      const activeOrg = group.organizations.find(
        (entry) => JSON.stringify(entry.context) === JSON.stringify(user.acting_context),
      );
      if (!activeOrg) {
        router.push(organizationPickerHref(role));
        return;
      }
      router.push(roleDashboardHref(role));
      return;
    }
    const entry = directEntry(group);
    if (!entry) return;
    if (JSON.stringify(entry.context) === JSON.stringify(user.acting_context)) {
      router.push(roleDashboardHref(role));
      return;
    }
    setBusy(true);
    try {
      const next = await switchContext(entry.context);
      saveUserSnapshot({ ...user, acting_context: next });
      setUser({ ...user, acting_context: next });
      router.push(roleDashboardHref(role));
      router.refresh();
    } catch {
      setToast(true);
    } finally {
      setBusy(false);
    }
  }

  const itemClass = (active: boolean) =>
    `flex min-h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-2xl px-3.5 py-2.5 text-sm font-semibold lg:w-full ${
      active ? "bg-white text-navy" : "text-white/80 hover:bg-white/10 hover:text-white"
    }`;
  // Flyout panel items: on mobile they sit inline in the horizontal
  // menu row (navy surface); on desktop they live in the white flyout
  // panel, so their colours flip at lg.
  const panelItemClass = (active: boolean) =>
    `flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 lg:w-full lg:whitespace-normal ${
      active
        ? "bg-white text-navy lg:bg-navy lg:text-white"
        : "text-white/80 hover:bg-white/10 hover:text-white lg:text-navy lg:hover:bg-mist lg:hover:text-navy"
    }`;
  const groupHeaderClass = (open: boolean) =>
    `flex min-h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-2xl px-3.5 py-2 text-sm font-semibold lg:w-full ${
      open ? "bg-white/15 text-white" : "text-white/85 hover:bg-white/10 hover:text-white"
    }`;
  // Flyout wrapper: `contents` on mobile so group header + items join
  // the horizontal menu row; a positioned anchor on desktop.
  const flyoutPanelClass = (open: boolean) =>
    `contents lg:absolute lg:left-full lg:top-0 lg:z-50 lg:block lg:w-64 lg:pl-3 lg:transition-all lg:duration-150 ${
      open
        ? "lg:visible lg:translate-x-0 lg:opacity-100"
        : "lg:pointer-events-none lg:invisible lg:-translate-x-1 lg:opacity-0"
    }`;
  const flyoutCardClass =
    "contents lg:block lg:max-h-[70dvh] lg:overflow-y-auto lg:rounded-3xl lg:bg-white lg:p-2 lg:shadow-xl lg:shadow-navy/15 lg:ring-1 lg:ring-navy/10";

  const teachingSectionLabel: Record<TeachingSection, string> = {
    overview: learning("workspaceTabOverview"),
    queue: learning("workspaceTabQueue"),
    classes: learning("workspaceTabClasses"),
    assignments: learning("workspaceTabAssignments"),
    courses: learning("workspaceTabCourses"),
  };

  // Classes is its own route; other sections swap in place on the
  // workspace page and navigate back to it from any sub-route.
  function goTeachingSection(item: TeachingSection) {
    setOpenGroup(null);
    const href = teachingSectionHref(item, pathname);
    if (href) router.push(href);
    else selectTeachingSection(item);
  }

  // Quick search is scoped to this private role space only: no other
  // roles, platform pages, switcher, or back links leak into it.
  const quickItems: QuickSearchItem[] = inTeachingSpace
    ? TEACHING_SECTIONS.map((item) => ({
        label: teachingSectionLabel[item],
        desc: t(`spaceName.${routeRole}`),
        icon: TEACHING_SECTION_ICONS[item],
        onSelect: () => goTeachingSection(item),
      }))
    : [{ label: t(`spaceName.${routeRole}`), href: roleDashboardHref(routeRole), icon: <RoleIcon role={routeRole} className="h-5 w-5" /> }];

  return (
    <div className="min-h-dvh bg-mist">
      {toast ? (
        <Toast title={t("toastSpaceOpenFailedTitle")} message={t("toastSpaceOpenFailedMessage")} tone="error" onClose={() => setToast(false)} />
      ) : null}
      {/* Alibaba-style centered frame: header, sidebar, and content
          share one max-width container on the mist background. */}
      <div className="mx-auto w-full max-w-[90rem] px-3 pb-[env(safe-area-inset-bottom)] sm:px-5 lg:px-6">
        {/* Protected header: brand, current space + organization,
            quick-search shortcuts, language, avatar. The sidebar
            below carries navigation only — nothing is named twice. */}
        <header className="sticky top-3 z-30 mt-3 flex min-h-16 items-center gap-3 rounded-3xl bg-white px-4 py-2">
          <Link href="/" className="flex min-w-0 shrink items-center gap-3" aria-label={nav("dashboard")}>
            <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy font-heading text-lg font-bold text-white">
              Br
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-brand" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-heading text-base font-bold text-ink">{t(`spaceName.${routeRole}`)}</span>
              <span className="flex items-center gap-1 truncate text-xs font-medium text-ink/55">
                {actingOrgName ? (
                  <>
                    <BuildingIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{actingOrgName}</span>
                  </>
                ) : (
                  <span className="truncate">
                    {nav("dashboard")}
                    {displayName ? ` · ${displayName}` : ""}
                  </span>
                )}
              </span>
            </span>
          </Link>
          <QuickSearch items={quickItems} className="ml-auto hidden w-72 shrink-0 md:block xl:w-96" />
          <span className="ml-auto hidden shrink-0 md:ml-0 lg:block">
            <LanguageSwitcher compact />
          </span>
          <AccountMenu initialSnapshot={initialSnapshot} sessionHint={sessionHint} />
        </header>

        <div className="lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:items-start lg:gap-5 xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-6">
          {/* One sticky sidebar inside the container; grouped menus
              fly out to the right instead of pushing content down. */}
          <aside className="relative z-40 mt-3 min-h-16 rounded-3xl bg-navy text-white lg:sticky lg:top-[6.25rem] lg:my-5 lg:flex lg:h-[calc(100dvh-7.75rem)] lg:min-h-[calc(100dvh-7.75rem)] lg:shrink-0 lg:self-start lg:flex-col lg:rounded-[1.75rem]">
            <nav
              aria-label={nav("dashboard")}
              onKeyDown={(event) => {
                if (event.key === "Escape") setOpenGroup(null);
              }}
              className="scroll-area scroll-area-light flex gap-1 overflow-x-auto px-3 py-3 lg:flex-col lg:overflow-visible lg:px-3 lg:py-4"
            >
              <div
                className="contents lg:relative lg:block"
                onMouseEnter={() => setOpenGroup("spaces")}
                onMouseLeave={() => setOpenGroup((open) => (open === "spaces" ? null : open))}
              >
                <button
                  type="button"
                  aria-haspopup="true"
                  aria-expanded={openGroup === "spaces"}
                  onClick={() => setOpenGroup((open) => (open === "spaces" ? null : "spaces"))}
                  className={groupHeaderClass(openGroup === "spaces")}
                >
                  <DashboardGlyph />
                  <span className="flex-1 text-left">{t("mySpaces")}</span>
                  <ChevronDownIcon className="h-4 w-4 shrink-0 -rotate-90" />
                </button>
                <div className={flyoutPanelClass(openGroup === "spaces")}>
                  <div className={flyoutCardClass}>
                    <p className="hidden px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-ink/45 lg:block">{t("mySpaces")}</p>
                    {spaces.map((role) => (
                      <button
                        key={role}
                        type="button"
                        disabled={busy}
                        aria-current={routeRole === role ? "page" : undefined}
                        onClick={() => {
                          setOpenGroup(null);
                          void openSpace(role);
                        }}
                        className={panelItemClass(routeRole === role)}
                      >
                        <RoleIcon role={role} className="h-5 w-5 shrink-0" />
                        <span className="truncate">{t(`spaceName.${role}`)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {inTeachingSpace
                ? TEACHING_SECTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-current={section === item ? "page" : undefined}
                      aria-label={
                        item === "queue" && pendingReviews
                          ? `${teachingSectionLabel[item]}: ${learning("detailPendingCount", { count: pendingReviews })}`
                          : undefined
                      }
                      onClick={() => goTeachingSection(item)}
                      className={`${itemClass(section === item)} cursor-pointer text-left`}
                    >
                      {TEACHING_SECTION_ICONS[item]}
                      <span className="min-w-0 flex-1 truncate">{teachingSectionLabel[item]}</span>
                      {item === "queue" && pendingReviews ? (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            section === item ? "bg-navy text-white" : "bg-amber-brand text-navy"
                          }`}
                        >
                          {pendingReviews}
                        </span>
                      ) : null}
                    </button>
                  ))
                : null}

              {/* Role switching is avatar-only in the teaching space. */}
              {!inTeachingSpace ? (
                <Link href="/me/switch" className={itemClass(false)}>
                  <UsersIcon className="h-5 w-5 shrink-0" />
                  {nav("switchRole")}
                </Link>
              ) : null}
              <Link href="/" className={`${itemClass(false)} lg:hidden`}>
                <ArrowLeftIcon className="h-5 w-5 shrink-0" />
                {t("backToPlatform")}
              </Link>
            </nav>
            {/* Compact footer: one main menu back to the platform. */}
            <div className="mt-auto hidden border-t border-white/10 px-3 py-3 lg:block">
              <Link href="/" className={itemClass(false)}>
                <ArrowLeftIcon className="h-5 w-5 shrink-0" />
                {t("backToPlatform")}
              </Link>
            </div>
          </aside>
          <div className="relative z-0 min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}

function DashboardGlyph() {
  return (
    <span className="grid shrink-0 grid-cols-2 gap-0.5" aria-hidden>
      {Array.from({ length: 4 }).map((_, i) => (
        <span key={i} className="h-1.5 w-1.5 rounded-[3px] bg-current" />
      ))}
    </span>
  );
}
