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
import { ownProfileHref } from "@/lib/profile";
import { AccountMenu } from "./account-menu";
import { Toast } from "./feedback";
import { ArrowLeftIcon, BuildingIcon, CompassIcon, DashboardIcon, RocketIcon, UserIcon, UsersIcon } from "./icons";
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

/**
 * Brewrise Space shell: a separate workspace layout for /me routes with
 * its own sidebar and topbar — never the shared platform header. The
 * sidebar lists only the role spaces the account actually holds
 * (Learning space, Teaching space, ...); there is no ambiguous common
 * dashboard entry. Organization scope comes from the acting context
 * chosen in the role/organization switcher and is shown, not re-chosen,
 * here.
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
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [toast, setToast] = useState(false);
  const [busy, setBusy] = useState(false);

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

  const routeRole = spaceRoleFromPath(pathname);
  const actingRole = user ? contextRoleKey(user.acting_context) : initialSnapshot ? contextRoleKey(initialSnapshot.acting_context) : "personal";
  const titleRole = pathname.startsWith("/me/switch") ? actingRole : routeRole;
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

  const navLinkClass = (active: boolean) =>
    `flex min-h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-2xl px-3.5 py-2.5 text-sm font-semibold lg:w-full ${
      active ? "bg-white text-navy" : "text-white/80 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <div className="min-h-dvh bg-mist lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      {toast ? (
        <Toast title={t("toastSpaceOpenFailedTitle")} message={t("toastSpaceOpenFailedMessage")} tone="error" onClose={() => setToast(false)} />
      ) : null}
      <aside className="bg-navy text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center gap-3 px-4 pb-2 pt-4 lg:px-5 lg:pt-6">
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white font-heading text-lg font-bold text-navy">
            Br
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-brand" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-heading text-base font-bold">{nav("dashboard")}</span>
            <span className="block truncate text-xs text-white/65">{t("spaceShellSubtitle")}</span>
          </span>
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
        <nav aria-label={nav("dashboard")} className="scroll-area flex gap-1.5 overflow-x-auto px-3 py-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-4">
          {spaces.map((role) => (
            <button
              key={role}
              type="button"
              disabled={busy}
              aria-current={routeRole === role ? "page" : undefined}
              onClick={() => openSpace(role)}
              className={`${navLinkClass(routeRole === role)} cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <RoleIcon role={role} className="h-5 w-5 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate">{t(`spaceName.${role}`)}</span>
                {role === actingRole && actingOrgName ? (
                  <span className={`hidden truncate text-xs font-medium lg:block ${routeRole === role ? "text-navy/60" : "text-white/55"}`}>
                    {actingOrgName}
                  </span>
                ) : null}
              </span>
            </button>
          ))}
          <Link href="/me/switch" aria-current={pathname.startsWith("/me/switch") ? "page" : undefined} className={navLinkClass(pathname.startsWith("/me/switch"))}>
            <UsersIcon className="h-5 w-5 shrink-0" />
            {nav("switchRole")}
          </Link>
          <div className="hidden lg:mt-auto lg:block">
            <Link href={ownProfileHref(user?.id ?? initialSnapshot?.id)} className={navLinkClass(false)}>
              <UserIcon className="h-5 w-5 shrink-0" />
              {nav("profile")}
            </Link>
            <Link href="/learning" className={navLinkClass(false)}>
              <CompassIcon className="h-5 w-5 shrink-0" />
              {nav("learning")}
            </Link>
            <Link href="/projects" className={navLinkClass(false)}>
              <RocketIcon className="h-5 w-5 shrink-0" />
              {nav("projects")}
            </Link>
            <Link href="/" className={navLinkClass(false)}>
              <ArrowLeftIcon className="h-5 w-5 shrink-0" />
              {t("backToPlatform")}
            </Link>
          </div>
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-14 items-center gap-3 border-b border-navy/5 bg-white/95 px-3 py-2 backdrop-blur sm:px-6">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mist text-navy lg:hidden">
            <DashboardIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-base font-bold text-ink sm:text-lg">
              {pathname.startsWith("/me/switch") ? nav("switchRole") : t(`spaceName.${titleRole}`)}
            </p>
            <p className="flex items-center gap-1 truncate text-xs text-ink/55">
              {actingOrgName ? (
                <>
                  <BuildingIcon className="h-3.5 w-3.5 shrink-0" />
                  {actingOrgName} · {roles(actingRole)}
                </>
              ) : (
                roles(actingRole)
              )}
            </p>
          </div>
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
