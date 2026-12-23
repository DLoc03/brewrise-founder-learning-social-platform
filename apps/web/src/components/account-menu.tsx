"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { AUTH_CHANGED_EVENT, fetchMeState, hasSessionHint, logout, switchContext, type ActingContext, type CurrentUser } from "@/lib/auth";
import { CheckIcon, DashboardIcon, LogoutIcon, UserIcon } from "./icons";
import { LanguageSwitcher } from "./language-switcher";
import { Select, useDismiss } from "./ui";
import { ChevronDownIcon } from "./icons";
import { RoleAvatar, contextRoleKey, membershipRoleKey, roleDashboardHref, type RoleKey } from "./role-avatar";

type RoleEntry = { context: ActingContext; role: RoleKey; detail?: string };
type RoleGroup = {
  role: RoleKey;
  /** Main context for the role itself (personal / role profile / platform). */
  main?: RoleEntry;
  /** Organization scopes nested under the role; never separate role rows. */
  organizations: RoleEntry[];
};

/**
 * Main roles only. Organization memberships nest under their role as a
 * compact scope picker, so many organizations never repeat role rows.
 * The server still validates every acting context before accepting it.
 */
function roleGroups(user: CurrentUser): RoleGroup[] {
  const groups = new Map<RoleKey, RoleGroup>();
  const ensure = (role: RoleKey) => {
    if (!groups.has(role)) groups.set(role, { role, organizations: [] });
    return groups.get(role)!;
  };
  ensure("personal").main = { context: { type: "personal" }, role: "personal" };
  for (const profile of user.role_profiles ?? []) {
    const role = contextRoleKey({ type: "role", role: profile.role });
    ensure(role).main = { context: { type: "role", role: profile.role }, role };
  }
  for (const membership of user.organization_memberships ?? []) {
    const role = membershipRoleKey(membership.membership_role);
    ensure(role).organizations.push({
      context: {
        type: "organization",
        organization_id: membership.organization_id,
        membership_role: membership.membership_role,
      },
      role,
      detail: membership.organization.name,
    });
  }
  if (user.is_platform_admin) {
    ensure("platform_admin").main = { context: { type: "platform" }, role: "platform_admin" };
  }
  return [...groups.values()];
}

export function AccountMenu() {
  const t = useTranslations("auth");
  const roles = useTranslations("roles");
  const tLearning = useTranslations("learning");
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [meFailed, setMeFailed] = useState(false);
  const [sessionHint, setSessionHint] = useState(false);
  const [open, setOpen] = useState(false);
  const [expandedRole, setExpandedRole] = useState<RoleKey | null>(null);
  const menuRef = useDismiss(open, () => setOpen(false));

  // The header lives in the layout and survives client navigation, so auth
  // state must refresh on route change and on explicit auth events
  // (login/register/logout/context switch), not only on first mount.
  useEffect(() => {
    let cancelled = false;
    const refresh = (force = false) => {
      setSessionHint(hasSessionHint());
      fetchMeState(force)
        .then((result) => {
          if (cancelled) return;
          if (result.status === "user") { setUser(result.user); setMeFailed(false); }
          else if (result.status === "guest") { setUser(null); setMeFailed(false); }
          else setMeFailed(true); // keep any known user; never flash login on error
        })
        .finally(() => { if (!cancelled) setLoaded(true); });
    };
    const refreshForced = () => refresh(true);
    const refreshOnFocus = () => refresh();
    refresh();
    window.addEventListener(AUTH_CHANGED_EVENT, refreshForced);
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, refreshForced);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [pathname]);

  // While resolving, or when /auth/me failed but a session cookie hint is
  // present, show an avatar placeholder — never the login button. Clicking
  // the placeholder retries with a forced refresh.
  if (!loaded || (!user && meFailed && sessionHint)) {
    return (
      <button
        type="button"
        aria-label={t("account")}
        onClick={() => fetchMeState(true).then((result) => {
          if (result.status === "user") { setUser(result.user); setMeFailed(false); }
          else if (result.status === "guest") { setUser(null); setMeFailed(false); }
        })}
        className="h-11 w-11 animate-pulse cursor-pointer rounded-full bg-navy/10 md:h-10 md:w-10"
      />
    );
  }
  if (!user) {
    return (
      <span className="flex items-center gap-2">
        <LanguageSwitcher compact />
        <Link href="/login" className="flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
          <UserIcon className="h-4 w-4" />
          {t("login")}
        </Link>
      </span>
    );
  }

  const groups = roleGroups(user);
  const currentRole = contextRoleKey(user.acting_context);
  const currentDetail =
    user.acting_context.type === "organization"
      ? (user.organization_memberships ?? []).find(
          (item) =>
            item.organization_id === (user.acting_context as { organization_id: number }).organization_id &&
            item.membership_role === (user.acting_context as { membership_role: string }).membership_role,
        )?.organization.name
      : undefined;

  async function choose(entry: RoleEntry) {
    const next = await switchContext(entry.context);
    setUser((current) => (current ? { ...current, acting_context: next } : current));
    setOpen(false);
    router.push(roleDashboardHref(entry.role));
    router.refresh();
  }

  async function signOut() {
    await logout();
    setUser(null);
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={menuRef} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="cursor-pointer rounded-full" aria-label={t("account")}>
        <RoleAvatar role={currentRole} label={roles(currentRole)} />
      </button>
      {open ? (
      <div className="absolute right-0 top-12 w-[min(20rem,calc(100vw-2rem))] rounded-3xl bg-white p-3 shadow-xl shadow-navy/10">
        <div className="flex items-center gap-3 rounded-2xl bg-mist px-4 py-3">
          <RoleAvatar role={currentRole} size="lg" label={roles(currentRole)} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-xs text-ink/60">{user.email}</p>
            <p className="mt-1 text-xs font-semibold text-teal-brand">
              {roles(currentRole)}
              {currentDetail ? ` · ${currentDetail}` : ""}
            </p>
          </div>
        </div>
        <Link href={roleDashboardHref(currentRole)} className="mt-2 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-navy hover:bg-mist">
          <DashboardIcon className="h-4 w-4" />
          {t("myDashboard")}
        </Link>
        <p className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-ink/50">{t("switchRole")}</p>
        <div className="scroll-area max-h-80 overflow-y-auto">
          {groups.map((group) => {
            const orgActive = group.organizations.find(
              (entry) => JSON.stringify(entry.context) === JSON.stringify(user.acting_context),
            );
            const mainActive = group.main && JSON.stringify(group.main.context) === JSON.stringify(user.acting_context);
            const active = Boolean(mainActive || orgActive);
            const expanded = expandedRole === group.role;
            return (
              <div key={group.role} className="rounded-2xl">
                <div className="flex items-center gap-1 pr-2">
                  <button
                    type="button"
                    onClick={() => group.main && choose(group.main)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-mist"
                  >
                    <RoleAvatar role={group.role} size="sm" label={roles(group.role)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{roles(group.role)}</span>
                      {orgActive?.detail ? (
                        <span className="block truncate text-xs text-ink/55">{orgActive.detail}</span>
                      ) : group.organizations.length > 0 ? (
                        <span className="block truncate text-xs text-ink/55">
                          {group.organizations.length} · {tLearning("orgPicker")}
                        </span>
                      ) : null}
                    </span>
                    {active ? <CheckIcon className="h-4 w-4 shrink-0 text-teal-brand" /> : null}
                  </button>
                  {group.organizations.length > 0 ? (
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={tLearning("switchOrganization")}
                      onClick={() => setExpandedRole(expanded ? null : group.role)}
                      className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-navy hover:bg-mist"
                    >
                      <ChevronDownIcon className={`h-4 w-4 transition ${expanded ? "rotate-180" : ""}`} />
                    </button>
                  ) : null}
                </div>
                {expanded && group.organizations.length > 0 ? (
                  <div className="px-3 pb-2 pl-14">
                    <Select
                      ariaLabel={tLearning("switchOrganization")}
                      value={orgActive ? String((orgActive.context as { organization_id: number }).organization_id) : "all"}
                      options={[
                        { value: "all", label: tLearning("allOrganizations") },
                        ...group.organizations.map((entry) => ({
                          value: String((entry.context as { organization_id: number }).organization_id),
                          label: entry.detail ?? "",
                        })),
                      ]}
                      onChange={(value) => {
                        const entry = group.organizations.find(
                          (item) => String((item.context as { organization_id: number }).organization_id) === value,
                        );
                        if (entry) choose(entry);
                        else if (group.main) choose(group.main);
                      }}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        <p className="px-4 pt-1 text-[11px] leading-4 text-ink/45">{tLearning("roleScopeHint")}</p>
        <div className="mt-2 rounded-2xl bg-mist/70">
          <LanguageSwitcher />
        </div>
        <button type="button" onClick={signOut} className="mt-2 flex w-full items-center gap-2 rounded-2xl px-4 py-2.5 text-left text-sm font-semibold text-red-700 hover:bg-red-50">
          <LogoutIcon className="h-4 w-4" />
          {t("logout")}
        </button>
      </div>
      ) : null}
    </div>
  );
}
