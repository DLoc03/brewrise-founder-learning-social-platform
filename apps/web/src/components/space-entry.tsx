"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { fetchMeState, saveUserSnapshot, switchContext } from "@/lib/auth";
import { directEntry, needsOrganizationPicker, organizationPickerHref, roleGroups } from "@/lib/role-groups";
import { PlayIcon } from "./icons";
import { contextRoleKey, roleDashboardHref } from "./role-avatar";
import { RoleDashboard } from "./role-dashboard";
import { DashboardShell } from "./skeletons";

/**
 * /me is only a smart entry into Brewrise Space: it opens the acting
 * role's own space (Learning, Teaching, ...) instead of showing an
 * ambiguous common dashboard. Multi-organization roles without a chosen
 * organization go to the organization picker. Accounts holding no role
 * space yet see the personal summary.
 */
export function SpaceEntry() {
  const t = useTranslations("dashboard");
  const nav = useTranslations("nav");
  const roles = useTranslations("roles");
  const router = useRouter();
  const [state, setState] = useState<"loading" | "guest" | "personal">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await fetchMeState();
      if (cancelled) return;
      if (result.status !== "user") {
        setState(result.status === "guest" ? "guest" : "personal");
        return;
      }
      const user = result.user;
      const groups = roleGroups(user).filter((group) => group.role !== "personal");
      if (groups.length === 0) {
        setState("personal");
        return;
      }
      const actingRole = contextRoleKey(user.acting_context);
      const group = groups.find((item) => item.role === actingRole) ?? groups[0];
      const activeOrg = group.organizations.find(
        (entry) => JSON.stringify(entry.context) === JSON.stringify(user.acting_context),
      );
      if (needsOrganizationPicker(group) && !activeOrg) {
        router.replace(organizationPickerHref(group.role));
        return;
      }
      const entry = activeOrg ?? directEntry(group);
      if (entry && JSON.stringify(entry.context) !== JSON.stringify(user.acting_context)) {
        try {
          const next = await switchContext(entry.context);
          saveUserSnapshot({ ...user, acting_context: next });
        } catch {
          // Land on the space anyway; it explains the missing context.
        }
      }
      if (!cancelled) router.replace(roleDashboardHref(group.role));
    })().catch(() => {
      if (!cancelled) setState("personal");
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (state === "guest") {
    return (
      <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">{nav("dashboard")}</h1>
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
          <Link href="/login" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            <PlayIcon className="h-4 w-4" />
            {t("login")}
          </Link>
        </section>
      </main>
    );
  }
  if (state === "personal") {
    // No role space held yet: personal summary lives in RoleDashboard.
    return <RoleDashboard role="personal" />;
  }
  return <DashboardShell role="personal" roleLabel={roles("personal")} dashboardLabel={nav("dashboard")} />;
}
