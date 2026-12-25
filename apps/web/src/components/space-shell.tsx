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
import {
  TEACHING_SECTIONS,
  TEACHING_SECTION_EVENT,
  isTeachingSection,
  selectTeachingSection,
  teachingSectionFromLocation,
  type TeachingSection,
} from "@/lib/space-sections";
import { AccountMenu } from "./account-menu";
import { Toast } from "./feedback";
import {
  ArrowLeftIcon,
  BookIcon,
  ChartIcon,
  ChevronDownIcon,
  FileIcon,
  GraduationIcon,
  UsersIcon,
} from "./icons";
import { LanguageSwitcher } from "./language-switcher";
import { RoleAvatar, RoleIcon, contextRoleKey, isRoleKey, roleDashboardHref, type RoleKey } from "./role-avatar";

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

const TEACHING_SECTION_ICONS: Record<TeachingSection, ReactNode> = {
  overview: <ChartIcon className="h-4.5 w-4.5 shrink-0" />,
  courses: <BookIcon className="h-4.5 w-4.5 shrink-0" />,
  assignments: <FileIcon className="h-4.5 w-4.5 shrink-0" />,
  queue: <GraduationIcon className="h-4.5 w-4.5 shrink-0" />,
  learners: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
};

/**
 * Protected layout (docs/UI_GUIDELINES.md, Layout layers): role-only
 * management spaces under /me/{role}. Exactly ONE sidebar — grouped,
 * collapsible menu hierarchy holding the role spaces and, for the
 * teaching/organization space, its sections (Overview, My courses,
 * Assignments, Grading queue, Learners). There is no second inner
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
  const roles = useTranslations("roles");
  const learning = useTranslations("learning");
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [toast, setToast] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spacesOpen, setSpacesOpen] = useState(true);
  const [teachingOpen, setTeachingOpen] = useState(true);
  const [section, setSection] = useState<TeachingSection>("overview");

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

  // Standalone switcher: no sidebar, no header — a centered card only.
  if (pathname === "/me/switch" || pathname.startsWith("/me/switch/")) {
    return (
      <div className="grid min-h-dvh place-items-center bg-mist px-3 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6">
        <div className="w-full max-w-xl rounded-[2rem] bg-white p-6 shadow-[0_24px_60px_-24px_rgb(11_34_57/0.25)] sm:p-8">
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
        <header className="sticky top-0 z-20 border-b border-navy/5 bg-white/95 backdrop-blur">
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
  const groupHeaderClass =
    "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-2xl px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-white/55 hover:bg-white/10 hover:text-white lg:w-full";

  const teachingSectionLabel: Record<TeachingSection, string> = {
    overview: learning("workspaceTabOverview"),
    courses: learning("workspaceTabCourses"),
    assignments: learning("workspaceTabAssignments"),
    queue: learning("workspaceTabQueue"),
    learners: learning("workspaceTabLearners"),
  };

  return (
    <div className="min-h-dvh bg-mist lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      {toast ? (
        <Toast title={t("toastSpaceOpenFailedTitle")} message={t("toastSpaceOpenFailedMessage")} tone="error" onClose={() => setToast(false)} />
      ) : null}
      <aside className="bg-navy text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center gap-3 px-4 pb-1 pt-4 lg:px-5 lg:pt-6">
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white font-heading text-lg font-bold text-navy">
            Br
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-brand" />
          </span>
          <span className="truncate font-heading text-base font-bold">{nav("dashboard")}</span>
        </div>
        {displayName ? (
          <div className="mx-4 mt-3 hidden items-center gap-3 rounded-2xl bg-white/10 px-3.5 py-3 lg:flex">
            <RoleAvatar role={actingRole} label={roles(actingRole)} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{displayName}</span>
              <span className="block truncate text-xs text-white/65">
                {roles(actingRole)}
                {actingOrgName ? ` · ${actingOrgName}` : ""}
              </span>
            </span>
          </div>
        ) : null}
        <nav
          aria-label={nav("dashboard")}
          className="scroll-area scroll-area-light flex gap-1 overflow-x-auto px-3 py-3 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:px-4"
        >
          {/* Group: the role spaces this account holds. */}
          <button
            type="button"
            aria-expanded={spacesOpen}
            onClick={() => setSpacesOpen((open) => !open)}
            className={groupHeaderClass}
          >
            <span className="flex-1 text-left">{t("mySpaces")}</span>
            <ChevronDownIcon className={`h-4 w-4 shrink-0 transition-transform ${spacesOpen ? "" : "-rotate-90"}`} />
          </button>
          {spacesOpen
            ? spaces.map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={busy}
                  aria-current={routeRole === role ? "page" : undefined}
                  onClick={() => openSpace(role)}
                  className={`${itemClass(routeRole === role)} cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <RoleIcon role={role} className="h-5 w-5 shrink-0" />
                  <span className="truncate">{t(`spaceName.${role}`)}</span>
                </button>
              ))
            : null}

          {/* Group: sections of the current teaching/organization space,
              merged into this one sidebar — no inner second sidebar. */}
          {inTeachingSpace ? (
            <>
              <button
                type="button"
                aria-expanded={teachingOpen}
                onClick={() => setTeachingOpen((open) => !open)}
                className={`${groupHeaderClass} lg:mt-3`}
              >
                <span className="flex-1 text-left">{t(`spaceName.${routeRole}`)}</span>
                <ChevronDownIcon className={`h-4 w-4 shrink-0 transition-transform ${teachingOpen ? "" : "-rotate-90"}`} />
              </button>
              {teachingOpen
                ? TEACHING_SECTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-current={section === item ? "page" : undefined}
                      onClick={() => selectTeachingSection(item)}
                      className={`${itemClass(section === item)} cursor-pointer text-left lg:pl-6`}
                    >
                      {TEACHING_SECTION_ICONS[item]}
                      <span className="truncate">{teachingSectionLabel[item]}</span>
                    </button>
                  ))
                : null}
            </>
          ) : null}

          <Link href="/me/switch" className={`${itemClass(false)} lg:mt-3`}>
            <UsersIcon className="h-5 w-5 shrink-0" />
            {nav("switchRole")}
          </Link>
        </nav>
        {/* Compact footer: one main menu back to the platform. */}
        <div className="hidden border-t border-white/10 px-4 py-3 lg:block">
          <Link href="/" className={itemClass(false)}>
            <ArrowLeftIcon className="h-5 w-5 shrink-0" />
            {t("backToPlatform")}
          </Link>
        </div>
      </aside>
      <div className="min-w-0">
        {/* Actions only — space, role, and organization are named once,
            in the sidebar, never repeated here. */}
        <header className="sticky top-0 z-20 flex min-h-14 items-center justify-end gap-3 bg-mist/95 px-3 py-2 backdrop-blur sm:px-6">
          <span className="hidden shrink-0 md:block">
            <LanguageSwitcher compact />
          </span>
          <AccountMenu initialSnapshot={initialSnapshot} sessionHint={sessionHint} />
        </header>
        <div className="pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    </div>
  );
}
