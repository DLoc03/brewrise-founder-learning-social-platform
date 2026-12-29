"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { fetchMeState, saveUserSnapshot, switchContext, type CurrentUser } from "@/lib/auth";
import { fetchMyLearning, type Enrollment } from "@/lib/learning";
import { fetchProjects, type ProjectLists } from "@/lib/projects";
import { directEntry, needsOrganizationPicker, organizationPickerHref, roleGroups } from "@/lib/role-groups";
import { ArrowRightIcon, BookIcon, BuildingIcon, ChartIcon, PlayIcon, RocketIcon } from "./icons";
import { RoleAvatar, membershipRoleKey, roleDashboardHref, type RoleKey } from "./role-avatar";
import { Toast } from "./feedback";
import { CompletionPreservedNote, coveragePercent, isCompletionPreserved } from "./progress-note";

/**
 * Không gian Brewrise (common space, /me): an overview dashboard with
 * its own layout, menu, and navigation — a light top bar and wide
 * overview cards — completely separate from the Protected role spaces
 * (/me/{role}), which use the navy single-sidebar shell. It summarizes
 * across the account: current path progress, roles and organizations
 * held, and entries into each role space. It is not a role space and
 * never borrows their menu; role work happens inside those spaces.
 * The public Profile remains the account's outward face.
 */
export function SpaceEntry() {
  const t = useTranslations("dashboard");
  const nav = useTranslations("nav");
  const roles = useTranslations("roles");
  const learning = useTranslations("learning");
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [projects, setProjects] = useState<ProjectLists | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await fetchMeState();
      if (cancelled) return;
      if (result.status === "user") {
        setUser(result.user);
        const [mine, projectLists] = await Promise.all([
          fetchMyLearning().catch(() => [] as Enrollment[]),
          fetchProjects().catch(() => null),
        ]);
        if (!cancelled) {
          setEnrollments(mine);
          setProjects(projectLists);
        }
      }
      if (!cancelled) setLoaded(true);
    })().catch(() => {
      if (!cancelled) setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function openSpace(role: RoleKey) {
    if (!user) return;
    const group = roleGroups(user).find((item) => item.role === role);
    if (!group) return;
    const activeOrg = group.organizations.find(
      (entry) => JSON.stringify(entry.context) === JSON.stringify(user.acting_context),
    );
    if (needsOrganizationPicker(group) && !activeOrg) {
      router.push(organizationPickerHref(role));
      return;
    }
    const entry = activeOrg ?? directEntry(group);
    if (entry && JSON.stringify(entry.context) !== JSON.stringify(user.acting_context)) {
      try {
        const next = await switchContext(entry.context);
        saveUserSnapshot({ ...user, acting_context: next });
      } catch {
        setToast(true);
        return;
      }
    }
    router.push(roleDashboardHref(role));
    router.refresh();
  }

  if (!loaded) {
    return (
      <main className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-8" aria-busy="true">
        <div className="min-h-40 animate-pulse rounded-[2rem] bg-navy/10" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="min-h-[6.25rem] animate-pulse rounded-[1.75rem] bg-white p-5" />
          ))}
        </div>
        <div className="mt-5 min-h-56 animate-pulse rounded-[1.75rem] bg-white p-6" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto w-full max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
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

  const spaces = roleGroups(user).filter((group) => group.role !== "personal");
  const current =
    enrollments.find((item) => !item.progress.completed) ??
    enrollments.find((item) => item.progress.completion_preserved && (item.progress.new_required_count ?? 0) > 0) ??
    enrollments[0] ??
    null;
  const completed = enrollments.filter((item) => item.progress.completed).length;
  const stats = [
    { label: t("joinedCourses"), value: enrollments.length },
    { label: t("completedCourses"), value: completed },
    { label: t("myProjects"), value: projects?.mine.length ?? 0 },
    { label: t("mySpaces"), value: spaces.length },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
      {toast ? (
        <Toast title={t("toastSpaceOpenFailedTitle")} message={t("toastSpaceOpenFailedMessage")} tone="error" onClose={() => setToast(false)} />
      ) : null}

      {/* Overview hero — the common dashboard's own visual identity,
          distinct from every role space. */}
      <section className="rounded-[2rem] bg-gradient-to-br from-navy via-navy to-teal-brand p-6 text-white sm:p-8">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-white/70">
          <ChartIcon className="h-4 w-4" />
          {t("commonOverview")}
        </p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{nav("dashboard")}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/80">{t("commonSubtitle", { name: user.name })}</p>
        {current ? (
          <div className="mt-6 rounded-3xl bg-white/10 p-5">
            <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              <span className="inline-flex items-center gap-2">
                <BookIcon className="h-4 w-4" />
                {t("currentPathProgress")}: {current.cohort.learning_path.title}
              </span>
              <span>
                {isCompletionPreserved(current.progress)
                  ? learning("completionPreservedTitle")
                  : `${current.progress.percent}%`}
              </span>
            </p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={coveragePercent(current.progress)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-amber-brand" style={{ width: `${coveragePercent(current.progress)}%` }} />
            </div>
            <CompletionPreservedNote progress={current.progress} className="mt-2 text-xs font-medium text-white" />
            <p className="mt-2 text-xs text-white/75">
              {current.cohort.name} · {learning("progress")}: {current.progress.lessons_completed}/{current.progress.lessons_total}
              {isCompletionPreserved(current.progress)
                ? ` · ${learning("currentCoverage", { percent: coveragePercent(current.progress) })}`
                : ""}
            </p>
            <Link
              href={`/learning/${current.id}?from=brewrise-space`}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy"
            >
              {learning("continueTitle")}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <p className="mt-6 rounded-3xl bg-white/10 p-5 text-sm text-white/85">{t("noCurrentPath")}</p>
        )}
      </section>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="min-h-[6.25rem] rounded-[1.75rem] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold text-ink">{stat.value}</p>
          </div>
        ))}
      </div>

      <section className="mt-5 rounded-[1.75rem] bg-white p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
          <BuildingIcon className="h-5 w-5" />
          {t("rolesAndOrganizations")}
        </h2>
        {spaces.length === 0 && user.organization_memberships.length === 0 ? (
          <p className="mt-3 text-sm text-ink/65">{t("noRolesYet")}</p>
        ) : (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {user.role_profiles.map((profile) => (
              <li key={`profile-${profile.id}`} className="flex items-center gap-3 rounded-3xl bg-mist px-4 py-3">
                <RoleAvatar role={profile.role as RoleKey} size="sm" label={roles(profile.role as RoleKey)} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{roles(profile.role as RoleKey)}</span>
              </li>
            ))}
            {user.organization_memberships.map((membership) => (
              <li key={`membership-${membership.id}`} className="flex items-center gap-3 rounded-3xl bg-mist px-4 py-3">
                <RoleAvatar role={membershipRoleKey(membership.membership_role)} size="sm" label={roles(membershipRoleKey(membership.membership_role))} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{membership.organization.name}</span>
                  <span className="block truncate text-xs text-ink/55">{roles(membershipRoleKey(membership.membership_role))}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
          <RocketIcon className="h-5 w-5" />
          {t("mySpaces")}
        </h2>
        {spaces.length === 0 ? (
          <p className="mt-4 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("noRolesYet")}</p>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {spaces.map((group) => (
              <button
                key={group.role}
                type="button"
                onClick={() => openSpace(group.role)}
                className="flex cursor-pointer items-center gap-4 rounded-[1.75rem] bg-white p-5 text-left hover:bg-white/80"
              >
                <RoleAvatar role={group.role} size="lg" label={roles(group.role)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold text-ink">{t(`spaceName.${group.role}`)}</span>
                  <span className="mt-0.5 block text-sm text-ink/60">
                    {group.organizations.length > 0
                      ? group.organizations.map((entry) => entry.detail).join(" · ")
                      : t(`roleDesc.${group.role}`)}
                  </span>
                </span>
                <ArrowRightIcon className="h-5 w-5 shrink-0 text-navy" />
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
