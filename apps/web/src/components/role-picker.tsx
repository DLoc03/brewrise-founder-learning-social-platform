"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  fetchMeState,
  saveUserSnapshot,
  switchContext,
  type CurrentUser,
} from "@/lib/auth";
import {
  directEntry,
  needsOrganizationPicker,
  organizationPickerHref,
  roleGroups,
  type RoleEntry,
  type RoleGroup,
} from "@/lib/role-groups";
import { ArrowRightIcon, BuildingIcon, CheckIcon } from "./icons";
import { RoleAvatar, roleDashboardHref, type RoleKey } from "./role-avatar";
import { PickerRowsSkeleton } from "./skeletons";
import { Toast } from "./feedback";

/**
 * Standalone role / organization chooser (no Public/Private/Protected
 * layout — a centered card only, like an account chooser). The avatar dropdown stays a
 * flat role list with organization counts; choosing a role that spans
 * several organizations lands here instead of expanding stacked rows.
 * Static titles paint first (server page); only the list data skeletons.
 */
export function RolePicker({ organizationRole }: { organizationRole?: RoleKey }) {
  const t = useTranslations("auth");
  const roles = useTranslations("roles");
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [switchFailed, setSwitchFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchMeState()
      .then((result) => {
        if (cancelled) return;
        setUser(result.status === "user" ? result.user : null);
      })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  async function choose(entry: RoleEntry) {
    if (!user || busy) return;
    setBusy(true);
    try {
      const next = await switchContext(entry.context);
      saveUserSnapshot({ ...user, acting_context: next });
      router.push(roleDashboardHref(entry.role));
      router.refresh();
    } catch {
      setSwitchFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) {
    // Same geometry as the route loading shells, so the loading.tsx
    // frame, this frame, and the landed list never shift. The back
    // link is static text and paints immediately on the org picker.
    if (organizationRole) {
      return (
        <div className="mt-6">
          <Link href="/me/switch" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline">
            ← {t("backToRoles")}
          </Link>
          <PickerRowsSkeleton variant="organization" />
        </div>
      );
    }
    return <PickerRowsSkeleton variant="role" />;
  }

  if (!user) {
    return (
      <section className="mt-6 rounded-[1.75rem] bg-mist p-6">
        <p className="text-sm text-ink/70">{t("loginToSwitch")}</p>
        <Link href="/login" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
          {t("login")}
        </Link>
      </section>
    );
  }

  const groups = roleGroups(user);
  const isActive = (entry?: RoleEntry) =>
    Boolean(entry && JSON.stringify(entry.context) === JSON.stringify(user.acting_context));

  const switchToast = switchFailed ? (
    <Toast title={t("toastSwitchRoleFailedTitle")} message={t("toastSwitchRoleFailedMessage")} tone="error" onClose={() => setSwitchFailed(false)} />
  ) : null;

  if (organizationRole) {
    const group: RoleGroup | undefined = groups.find((item) => item.role === organizationRole);
    const entries: RoleEntry[] = group
      ? [...(group.main ? [{ ...group.main, detail: t("allOrganizationsRole") }] : []), ...group.organizations]
      : [];
    return (
      <div className="mt-6">
        {switchToast}
        <Link href="/me/switch" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline">
          ← {t("backToRoles")}
        </Link>
        {entries.length === 0 ? (
          <p className="mt-4 rounded-[1.75rem] bg-mist p-6 text-sm text-ink/70">{t("noRolesToSwitch")}</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {entries.map((entry) => (
              <li key={JSON.stringify(entry.context)}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => choose(entry)}
                  className="flex min-h-[5.5rem] w-full cursor-pointer items-center gap-4 rounded-[1.75rem] bg-mist p-5 text-left hover:bg-navy/5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-navy">
                    <BuildingIcon className="h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-ink">{entry.detail}</span>
                    <span className="mt-0.5 block text-sm text-ink/60">{roles(entry.role)}</span>
                  </span>
                  {isActive(entry) ? <CheckIcon className="h-5 w-5 shrink-0 text-teal-brand" /> : <ArrowRightIcon className="h-5 w-5 shrink-0 text-navy" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <ul className="mt-6 space-y-3">
      {switchToast}
      {groups.map((group) => {
        const active = isActive(group.main) || group.organizations.some((entry) => isActive(entry));
        const activeOrg = group.organizations.find((entry) => isActive(entry));
        return (
          <li key={group.role}>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (needsOrganizationPicker(group)) router.push(organizationPickerHref(group.role));
                else {
                  const entry = directEntry(group);
                  if (entry) choose(entry);
                }
              }}
              className="flex min-h-[5.5rem] w-full cursor-pointer items-center gap-4 rounded-[1.75rem] bg-mist p-5 text-left hover:bg-navy/5 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RoleAvatar role={group.role} size="lg" label={roles(group.role)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-ink">{roles(group.role)}</span>
                <span className="mt-0.5 block truncate text-sm text-ink/60">
                  {activeOrg?.detail ??
                    (group.organizations.length > 0
                      ? t("organizationCount", { count: group.organizations.length })
                      : "")}
                </span>
              </span>
              {active ? <CheckIcon className="h-5 w-5 shrink-0 text-teal-brand" /> : <ArrowRightIcon className="h-5 w-5 shrink-0 text-navy" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
