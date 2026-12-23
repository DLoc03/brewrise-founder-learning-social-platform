"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { fetchMe, logout, switchContext, type ActingContext, type CurrentUser } from "@/lib/auth";
import { CheckIcon, DashboardIcon, LogoutIcon, UserIcon } from "./icons";
import { LanguageSwitcher } from "./language-switcher";
import { RoleAvatar, contextRoleKey, membershipRoleKey, roleDashboardHref, type RoleKey } from "./role-avatar";

type RoleEntry = { context: ActingContext; role: RoleKey; detail?: string };

function roleEntries(user: CurrentUser): RoleEntry[] {
  return [
    { context: { type: "personal" }, role: "personal" },
    ...user.role_profiles.map((profile) => ({
      context: { type: "role" as const, role: profile.role },
      role: contextRoleKey({ type: "role", role: profile.role }),
    })),
    ...user.organization_memberships.map((membership) => ({
      context: {
        type: "organization" as const,
        organization_id: membership.organization_id,
        membership_role: membership.membership_role,
      },
      role: membershipRoleKey(membership.membership_role),
      detail: membership.organization.name,
    })),
    ...(user.is_platform_admin ? [{ context: { type: "platform" as const }, role: "platform_admin" as RoleKey }] : []),
  ];
}

export function AccountMenu() {
  const t = useTranslations("auth");
  const roles = useTranslations("roles");
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetchMe().then(setUser).finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <span className="h-10 w-10 rounded-full bg-mist" aria-hidden />;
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

  const entries = roleEntries(user);
  const currentRole = contextRoleKey(user.acting_context);
  const currentDetail =
    user.acting_context.type === "organization"
      ? user.organization_memberships.find(
          (item) =>
            item.organization_id === (user.acting_context as { organization_id: number }).organization_id &&
            item.membership_role === (user.acting_context as { membership_role: string }).membership_role,
        )?.organization.name
      : undefined;

  async function choose(entry: RoleEntry) {
    const next = await switchContext(entry.context);
    setUser((current) => (current ? { ...current, acting_context: next } : current));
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
    <details className="group relative">
      <summary className="cursor-pointer list-none rounded-full" aria-label={t("account")}>
        <RoleAvatar role={currentRole} label={roles(currentRole)} />
      </summary>
      <div className="absolute right-0 top-12 w-80 rounded-3xl bg-white p-3 shadow-xl shadow-navy/10">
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
        <div className="scroll-area max-h-72 overflow-y-auto">
          {entries.map((entry, index) => {
            const active = JSON.stringify(entry.context) === JSON.stringify(user.acting_context);
            return (
              <button key={index} type="button" onClick={() => choose(entry)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-mist">
                <RoleAvatar role={entry.role} size="sm" label={roles(entry.role)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{roles(entry.role)}</span>
                  {entry.detail ? <span className="block truncate text-xs text-ink/55">{entry.detail}</span> : null}
                </span>
                {active ? <CheckIcon className="h-4 w-4 shrink-0 text-teal-brand" /> : null}
              </button>
            );
          })}
        </div>
        <div className="mt-2 rounded-2xl bg-mist/70">
          <LanguageSwitcher />
        </div>
        <button type="button" onClick={signOut} className="mt-2 flex w-full items-center gap-2 rounded-2xl px-4 py-2.5 text-left text-sm font-semibold text-red-700 hover:bg-red-50">
          <LogoutIcon className="h-4 w-4" />
          {t("logout")}
        </button>
      </div>
    </details>
  );
}
