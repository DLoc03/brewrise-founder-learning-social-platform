"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { fetchMe, logout, switchContext, type ActingContext, type CurrentUser } from "@/lib/auth";
import { CheckIcon, LogoutIcon, UserIcon } from "./icons";

function contextLabel(context: ActingContext, user: CurrentUser, personal: string, platform: string): string {
  if (context.type === "personal") return personal;
  if (context.type === "platform") return platform;
  if (context.type === "role") return context.role;
  const membership = user.organization_memberships.find(
    (item) => item.organization_id === context.organization_id && item.membership_role === context.membership_role,
  );
  return membership ? `${membership.organization.name} · ${context.membership_role}` : context.membership_role;
}

export function AccountMenu() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetchMe()
      .then(setUser)
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <span className="h-10 w-10 rounded-full bg-mist" aria-hidden />;
  if (!user) {
    return (
      <Link href="/login" className="flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
        <UserIcon className="h-4 w-4" />
        {t("login")}
      </Link>
    );
  }

  const contexts: ActingContext[] = [
    { type: "personal" },
    ...user.role_profiles.map((profile) => ({ type: "role" as const, role: profile.role })),
    ...user.organization_memberships.map((membership) => ({
      type: "organization" as const,
      organization_id: membership.organization_id,
      membership_role: membership.membership_role,
    })),
    ...(user.is_platform_admin ? [{ type: "platform" as const }] : []),
  ];

  async function choose(context: ActingContext) {
    const next = await switchContext(context);
    setUser((current) => (current ? { ...current, acting_context: next } : current));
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
      <summary
        className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full bg-navy text-sm font-bold text-white"
        aria-label={t("account")}
      >
        {user.name.charAt(0).toUpperCase()}
      </summary>
      <div className="absolute right-0 top-12 w-80 rounded-3xl bg-white p-3 shadow-xl shadow-navy/10">
        <div className="rounded-2xl bg-mist px-4 py-3">
          <p className="text-sm font-semibold text-ink">{user.name}</p>
          <p className="text-xs text-ink/60">{user.email}</p>
          <p className="mt-1 text-xs font-medium text-teal-brand">
            {t("context")}: {contextLabel(user.acting_context, user, t("personal"), t("platform"))}
          </p>
        </div>
        <p className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-ink/50">{t("switchContext")}</p>
        <div className="scroll-area max-h-64 overflow-y-auto">
          {contexts.map((context, index) => (
            <button
              key={index}
              type="button"
              onClick={() => choose(context)}
              className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-left text-sm font-medium text-ink hover:bg-mist"
            >
              <span>{contextLabel(context, user, t("personal"), t("platform"))}</span>
              {JSON.stringify(context) === JSON.stringify(user.acting_context) ? <CheckIcon className="h-4 w-4 shrink-0 text-teal-brand" /> : null}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={signOut}
          className="mt-2 flex w-full items-center gap-2 rounded-2xl px-4 py-2.5 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
        >
          <LogoutIcon className="h-4 w-4" />
          {t("logout")}
        </button>
      </div>
    </details>
  );
}
