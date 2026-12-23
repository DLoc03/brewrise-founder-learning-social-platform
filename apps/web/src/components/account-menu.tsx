"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { AUTH_CHANGED_EVENT, fetchMeState, hasSessionHint, logout, readUserSnapshot, saveUserSnapshot, switchContext, type ActingContext, type CurrentUser, type UserSnapshot } from "@/lib/auth";
import { CheckIcon, DashboardIcon, LogoutIcon, UserIcon } from "./icons";
import { LanguageSwitcher } from "./language-switcher";
import { Select, useDismiss } from "./ui";
import { ChevronDownIcon } from "./icons";
import { RoleAvatar, contextRoleKey, membershipRoleKey, roleDashboardHref, type RoleKey } from "./role-avatar";
import { ownProfileHref } from "@/lib/profile";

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

export function AccountMenu({
  initialSnapshot = null,
  sessionHint: initialSessionHint = false,
}: {
  initialSnapshot?: UserSnapshot | null;
  sessionHint?: boolean;
}) {
  const t = useTranslations("auth");
  const roles = useTranslations("roles");
  const tLearning = useTranslations("learning");
  const nav = useTranslations("nav");
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [meFailed, setMeFailed] = useState(false);
  const [sessionHint, setSessionHint] = useState(initialSessionHint);
  // Last-known snapshot renders the identical avatar on first paint (the
  // server passes it from the snapshot cookie, so SSR and hydration agree);
  // /auth/me revalidates behind it and only swaps when something changed.
  const [snapshot, setSnapshot] = useState<UserSnapshot | null>(initialSnapshot);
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
      setSnapshot((current) => current ?? readUserSnapshot());
      fetchMeState(force)
        .then((result) => {
          if (cancelled) return;
          if (result.status === "user") {
            setUser(result.user);
            setSnapshot({ id: result.user.id, name: result.user.name, acting_context: result.user.acting_context });
            setMeFailed(false);
          } else if (result.status === "guest") {
            setUser(null);
            setSnapshot(null);
            setMeFailed(false);
          } else setMeFailed(true); // keep known user/snapshot; never flash login on error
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

  // Fixed-size account slot: avatar, placeholder, and login states share
  // one reserved box so the header never shifts while auth resolves.
  const slotClass = "grid h-10 w-10 shrink-0 place-items-center";

  if (!user && snapshot) {
    // Known user, revalidating: identical avatar from the snapshot, no
    // placeholder, no pulse, no login flash. The menu opens with the
    // snapshot identity until full user data lands.
    const snapshotRole = contextRoleKey(snapshot.acting_context);
    return (
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`${slotClass} cursor-pointer rounded-full`}
          aria-label={t("account")}
        >
          <RoleAvatar role={snapshotRole} label={roles(snapshotRole)} />
        </button>
        {open ? (
          <div className="fixed inset-x-3 top-[4rem] rounded-3xl bg-white p-3 shadow-xl shadow-navy/10 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[min(20rem,calc(100vw-2rem))]">
            <div className="flex items-center gap-3 rounded-2xl bg-mist px-4 py-3">
              <RoleAvatar role={snapshotRole} size="lg" label={roles(snapshotRole)} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{snapshot.name}</p>
                <p className="mt-1 text-xs font-semibold text-teal-brand">{roles(snapshotRole)}</p>
              </div>
            </div>
            <Link href={ownProfileHref(snapshot.id)} onClick={() => setOpen(false)} className="mt-2 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-navy hover:bg-mist">
              <UserIcon className="h-4 w-4" />
              {nav("profile")}
            </Link>
            <Link href="/me" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-navy hover:bg-mist">
              <DashboardIcon className="h-4 w-4" />
              {t("myDashboard")}
            </Link>
            <div className="mt-2 rounded-2xl bg-mist/70">
              <LanguageSwitcher />
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // No snapshot: a session hint without a snapshot (pre-snapshot session)
  // shows a static avatar-sized placeholder while resolving; a true guest
  // sees the login button immediately, with no placeholder flash.
  if (!user && sessionHint && (!loaded || meFailed)) {
    return (
      <span className={slotClass} aria-hidden>
        <span className="grid h-10 w-10 place-items-center rounded-full bg-navy/10 text-navy/40">
          <UserIcon className="h-5 w-5" />
        </span>
      </span>
    );
  }
  if (!user) {
    return (
      <span className="flex shrink-0 items-center gap-2">
        <span className="hidden md:block">
          <LanguageSwitcher compact />
        </span>
        <Link
          href="/login"
          className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-navy px-3.5 text-sm font-semibold text-white sm:px-4"
        >
          <UserIcon className="h-4 w-4 shrink-0" />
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
    setUser((current) => {
      if (!current) return current;
      const updated = { ...current, acting_context: next };
      saveUserSnapshot(updated);
      setSnapshot({ id: updated.id, name: updated.name, acting_context: next });
      return updated;
    });
    setOpen(false);
    router.push(roleDashboardHref(entry.role));
    router.refresh();
  }

  async function signOut() {
    await logout();
    setUser(null);
    setSnapshot(null);
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="grid h-10 w-10 cursor-pointer place-items-center rounded-full" aria-label={t("account")}>
        <RoleAvatar role={currentRole} label={roles(currentRole)} />
      </button>
      {open ? (
      <div className="fixed inset-x-3 top-[4rem] max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-3xl bg-white p-3 shadow-xl shadow-navy/10 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:max-h-[calc(100dvh-6rem)] sm:w-[min(20rem,calc(100vw-2rem))]">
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
        <Link href={ownProfileHref(user.id)} onClick={() => setOpen(false)} className="mt-2 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-navy hover:bg-mist">
          <UserIcon className="h-4 w-4" />
          {nav("profile")}
        </Link>
        <Link href="/me" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-navy hover:bg-mist">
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
