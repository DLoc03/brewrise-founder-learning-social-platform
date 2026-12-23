"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  fetchMe,
  fetchOrganizationMembers,
  switchContext,
  type CurrentUser,
  type OrganizationMember,
} from "@/lib/auth";
import { fetchMyLearning, fetchPaths, type Enrollment, type LearningPath } from "@/lib/learning";
import { fetchProjects, type ProjectLists } from "@/lib/projects";
import { ArrowRightIcon, AwardIcon, BookIcon, BuildingIcon, ChartIcon, FlagIcon, PlayIcon, RocketIcon, ShieldIcon } from "./icons";
import { InstructorQueue } from "./instructor-queue";
import { InvestorPipeline } from "./investor-pipeline";
import { EnrollmentCard, SectionHeader } from "./learning-cards";
import { RoleAvatar, RoleIcon, membershipRoleKey, roleDashboardHref, type RoleKey } from "./role-avatar";
import { DelayedSkeleton } from "./skeletons";

function availableRoles(user: CurrentUser): RoleKey[] {
  const roles = new Set<RoleKey>(["personal"]);
  for (const profile of user.role_profiles) {
    if (["learner", "mentor", "instructor", "investor"].includes(profile.role)) roles.add(profile.role as RoleKey);
  }
  for (const membership of user.organization_memberships) roles.add(membershipRoleKey(membership.membership_role));
  if (user.is_platform_admin) roles.add("platform_admin");
  return [...roles];
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-h-[6.25rem] rounded-[1.75rem] bg-white p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
    </div>
  );
}

function EmptyNote({ text }: { text: string }) {
  return <p className="rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{text}</p>;
}

type DashboardData = {
  user: CurrentUser;
  enrollments: Enrollment[];
  paths: LearningPath[];
  projects: ProjectLists | null;
};

/**
 * Last dashboard payload, kept across role switches so switching roles
 * renders the previous data instantly and revalidates behind it instead
 * of collapsing to a loading line and pushing content around.
 */
let dashboardCache: DashboardData | null = null;

function Bar({ className }: { className: string }) {
  return <span className={`block rounded-full bg-navy/10 ${className}`} aria-hidden />;
}

/**
 * Loading shell with the same reserved dimensions as the loaded dashboard:
 * header card, role nav, stat row, and a content section. The role avatar
 * and title are known from the route, so they render for real immediately.
 */
function DashboardSkeleton({ role }: { role: RoleKey }) {
  const roles = useTranslations("roles");
  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8" aria-busy="true">
      <div className="flex min-h-[8.5rem] flex-wrap items-center gap-4 rounded-[1.75rem] bg-white p-5 sm:p-6">
        <RoleAvatar role={role} size="lg" label={roles(role)} />
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-ink sm:text-3xl">
            <RoleIcon role={role} className="h-7 w-7 shrink-0 text-navy" />
            {roles(role)}
          </h1>
          <Bar className="mt-3 h-3.5 w-56 max-w-full" />
          <Bar className="mt-2.5 h-5 w-40 max-w-full" />
        </div>
      </div>
      <div className="mt-5 flex min-h-10 flex-wrap gap-2" aria-hidden>
        <Bar className="h-10 w-28" />
        <Bar className="h-10 w-32" />
        <Bar className="h-10 w-24" />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-3" aria-hidden>
        <div className="min-h-[6.25rem] rounded-[1.75rem] bg-white p-5"><Bar className="h-3 w-24" /><Bar className="mt-3 h-7 w-14" /></div>
        <div className="min-h-[6.25rem] rounded-[1.75rem] bg-white p-5"><Bar className="h-3 w-24" /><Bar className="mt-3 h-7 w-14" /></div>
        <div className="min-h-[6.25rem] rounded-[1.75rem] bg-white p-5"><Bar className="h-3 w-24" /><Bar className="mt-3 h-7 w-14" /></div>
      </div>
      <div className="mt-10 min-h-56 rounded-[1.75rem] bg-white p-6" aria-hidden>
        <Bar className="h-5 w-48 max-w-full" />
        <Bar className="mt-4 h-3.5 w-full" />
        <Bar className="mt-2.5 h-3.5 w-4/5" />
        <Bar className="mt-2.5 h-3.5 w-3/5" />
      </div>
    </main>
  );
}

export function RoleDashboard({ role }: { role: RoleKey }) {
  const t = useTranslations("dashboard");
  const roles = useTranslations("roles");
  const learning = useTranslations("learning");
  const [user, setUser] = useState<CurrentUser | null>(dashboardCache?.user ?? null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>(dashboardCache?.enrollments ?? []);
  const [paths, setPaths] = useState<LearningPath[]>(dashboardCache?.paths ?? []);
  const [projects, setProjects] = useState<ProjectLists | null>(dashboardCache?.projects ?? null);
  const [members, setMembers] = useState<Record<number, OrganizationMember[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(Boolean(dashboardCache));

  const refresh = useCallback(async () => {
    const me = await fetchMe();
    setUser(me);
    if (me) {
      const [mine, publicPaths, projectLists] = await Promise.all([
        fetchMyLearning().catch(() => [] as Enrollment[]),
        fetchPaths().catch(() => [] as LearningPath[]),
        fetchProjects().catch(() => null),
      ]);
      setEnrollments(mine);
      setPaths(publicPaths);
      setProjects(projectLists);
      dashboardCache = { user: me, enrollments: mine, paths: publicPaths, projects: projectLists };
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  if (!loaded) return <DelayedSkeleton><DashboardSkeleton role={role} /></DelayedSkeleton>;

  if (!user) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <section className="rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
          <Link href="/login" className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            <PlayIcon className="h-4 w-4" />
            {t("login")}
          </Link>
        </section>
      </main>
    );
  }

  const mine = availableRoles(user);
  const hasRole = mine.includes(role);
  const profile = user.role_profiles.find((item) => item.role === role);
  const completed = enrollments.filter((item) => item.progress.completed).length;
  const instructorOrgs = user.organization_memberships.filter((item) => item.membership_role === "instructor");
  const adminOrgs = user.organization_memberships.filter((item) => item.membership_role === "organization_admin");
  const instructorPaths = paths.filter((path) => instructorOrgs.some((item) => item.organization_id === path.organization.id));

  async function loadMembers(organizationId: number, asPlatform: boolean) {
    try {
      if (asPlatform) await switchContext({ type: "platform" });
      else await switchContext({ type: "organization", organization_id: organizationId, membership_role: "organization_admin" });
      const list = await fetchOrganizationMembers(organizationId);
      setMembers((current) => ({ ...current, [organizationId]: list }));
    } catch {
      setMessage(t("error"));
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <div className="flex min-h-[8.5rem] flex-wrap items-center gap-4 rounded-[1.75rem] bg-white p-5 sm:p-6">
        <RoleAvatar role={role} size="lg" label={roles(role)} />
        <div className="min-w-0 sm:min-w-56 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold text-ink sm:text-3xl">
            <RoleIcon role={role} className="h-7 w-7 shrink-0 text-navy" />
            {roles(role)}
          </h1>
          <p className="mt-1 break-all text-sm text-ink/60">
            {user.name} · {user.email}
          </p>
          {profile ? (
            <p className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-mist px-3 py-1 text-teal-brand">
                {t("verification")}: {["unverified","pending","verified","confirmed"].includes(profile.verification_status) ? t(`verificationStatus.${profile.verification_status}`) : profile.verification_status}
              </span>
              {profile.current_gate ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-mist px-3 py-1 text-navy">
                  <FlagIcon className="h-3.5 w-3.5" />
                  {t("currentGate")}: {["starting","founder_ready","verified","building","funded"].includes(profile.current_gate) ? t(`gate.${profile.current_gate}`) : profile.current_gate}
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
      </div>

      <nav className="mt-5 flex min-h-10 flex-wrap gap-2" aria-label={t("myRoles")}>
        {mine.map((item) => (
          <Link
            key={item}
            href={roleDashboardHref(item)}
            scroll={false}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
              item === role ? "bg-navy text-white" : "bg-white text-navy hover:bg-navy hover:text-white"
            }`}
          >
            <RoleIcon role={item} className="h-4 w-4" />
            {roles(item)}
          </Link>
        ))}
      </nav>

      {message ? <p role="status" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 rounded-2xl bg-navy px-4 py-3 text-sm font-medium text-white shadow-xl shadow-navy/20 sm:inset-x-auto sm:right-6 md:bottom-6">{message}</p> : null}

      {!hasRole ? (
        <div className="mt-8">
          <EmptyNote text={t("roleNotHeld")} />
        </div>
      ) : role === "personal" ? (
        <section className="mt-8">
          <SectionHeader icon={<AwardIcon className="h-5 w-5 text-navy" />} title={t("myRoles")} />
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {mine.filter((item) => item !== "personal").map((item) => (
              <Link key={item} href={roleDashboardHref(item)} className="flex items-center gap-4 rounded-[1.75rem] bg-white p-5 hover:bg-mist">
                <RoleAvatar role={item} size="lg" label={roles(item)} />
                <span className="flex-1">
                  <span className="block text-lg font-bold text-ink">{roles(item)}</span>
                  <span className="mt-0.5 block text-sm text-ink/60">{t(`roleDesc.${item}`)}</span>
                </span>
                <ArrowRightIcon className="h-5 w-5 text-navy" />
              </Link>
            ))}
          </div>
          {mine.length <= 1 ? <div className="mt-4"><EmptyNote text={t("noRolesYet")} /></div> : null}
        </section>
      ) : role === "learner" ? (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <StatCard label={t("joinedCourses")} value={String(enrollments.length)} />
            <StatCard label={t("completedCourses")} value={String(completed)} />
            <StatCard label={t("myProjects")} value={String(projects?.mine.length ?? 0)} />
          </div>
          <section className="mt-10">
            <SectionHeader
              icon={<BookIcon className="h-5 w-5 text-navy" />}
              title={learning("myCourses")}
              href="/learning/my"
              actionLabel={learning("exploreAll")}
            />
            {enrollments.length === 0 ? (
              <div className="mt-4"><EmptyNote text={learning("noCourses")} /></div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {enrollments.slice(0, 3).map((enrollment) => (
                  <EnrollmentCard key={enrollment.id} enrollment={enrollment} />
                ))}
              </div>
            )}
          </section>
          <section className="mt-10">
            <SectionHeader icon={<FlagIcon className="h-5 w-5 text-navy" />} title={t("journey")} />
            <div className="mt-4">
              <EmptyNote text={t("journeyComing")} />
            </div>
          </section>
        </>
      ) : role === "instructor" ? (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <StatCard label={t("teachingOrganizations")} value={String(instructorOrgs.length)} />
            <StatCard label={t("organizationPaths")} value={String(instructorPaths.length)} />
            <StatCard
              label={t("openCohorts")}
              value={String(instructorPaths.flatMap((path) => path.cohorts ?? []).filter((cohort) => cohort.status === "open").length)}
            />
          </div>
          <section className="mt-10">
            <SectionHeader icon={<BookIcon className="h-5 w-5 text-navy" />} title={t("organizationPaths")} />
            {instructorPaths.length === 0 ? (
              <div className="mt-4"><EmptyNote text={t("noOrganizationPaths")} /></div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {instructorPaths.map((path) => (
                  <article key={path.id} className="rounded-[1.75rem] bg-white p-5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
                      <BuildingIcon className="h-4 w-4" />
                      {path.organization.name}
                    </p>
                    <h3 className="mt-2 text-lg font-bold text-ink">{path.title}</h3>
                    <p className="mt-2 text-sm text-ink/60">
                      {(path.cohorts ?? []).map((cohort) => `${cohort.name} · ${cohort.status === "open" ? learning("cohortOpen") : learning("cohortClosed")}`).join(" · ") || t("noCohorts")}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
          <div className="mt-10">
            <InstructorQueue user={user} />
          </div>
        </>
      ) : role === "mentor" ? (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <StatCard label={t("invitedProjects")} value={String(projects?.invited_to_mentor.length ?? 0)} />
            <StatCard label={t("pitchingProjects")} value={String(projects?.pitching.length ?? 0)} />
          </div>
          <section className="mt-10">
            <SectionHeader
              icon={<RocketIcon className="h-5 w-5 text-navy" />}
              title={t("invitedProjects")}
              href="/projects"
              actionLabel={learning("exploreAll")}
            />
            {!projects || projects.invited_to_mentor.length === 0 ? (
              <div className="mt-4"><EmptyNote text={t("noInvitedProjects")} /></div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {projects.invited_to_mentor.map((project) => (
                  <article key={project.id} className="rounded-[1.75rem] bg-white p-5">
                    <h3 className="text-lg font-bold text-ink">{project.name}</h3>
                    <p className="mt-1 text-sm leading-6 text-ink/70">{project.summary}</p>
                    <Link href="/projects" className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                      {t("openProjects")}
                      <ArrowRightIcon className="h-4 w-4" />
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : role === "investor" ? (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <StatCard label={t("founderReadyProjects")} value={String(projects?.public_founder_ready.length ?? 0)} />
            <StatCard label={t("portfolio")} value="—" />
          </div>
{user ? <InvestorPipeline user={user} /> : null}
          <section className="mt-10">
            <SectionHeader
              icon={<RocketIcon className="h-5 w-5 text-navy" />}
              title={t("founderReadyProjects")}
              href="/projects"
              actionLabel={learning("exploreAll")}
            />
            {!projects || projects.public_founder_ready.length === 0 ? (
              <div className="mt-4"><EmptyNote text={t("noFounderReady")} /></div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {projects.public_founder_ready.map((project) => (
                  <article key={project.id} className="rounded-[1.75rem] bg-white p-5">
                    <h3 className="text-lg font-bold text-ink">{project.name}</h3>
                    <p className="mt-1 text-sm leading-6 text-ink/70">{project.summary}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : role === "organization_admin" ? (
        <section className="mt-10">
          <SectionHeader icon={<BuildingIcon className="h-5 w-5 text-navy" />} title={t("managedOrganizations")} />
          {adminOrgs.length === 0 ? (
            <div className="mt-4"><EmptyNote text={t("noManagedOrganizations")} /></div>
          ) : (
            <div className="mt-4 space-y-4">
              {adminOrgs.map((membership) => (
                <article key={membership.id} className="rounded-[1.75rem] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold text-ink">{membership.organization.name}</h3>
                    <button
                      type="button"
                      onClick={() => loadMembers(membership.organization_id, false)}
                      className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
                    >
                      {t("viewMembers")}
                    </button>
                  </div>
                  <p className="mt-2 text-sm text-ink/60">
                    {t("organizationPaths")}: {paths.filter((path) => path.organization.id === membership.organization_id).length}
                  </p>
                  {members[membership.organization_id] ? (
                    <ul className="mt-4 space-y-2">
                      {members[membership.organization_id].map((member) => (
                        <li key={member.id} className="flex items-center gap-3 rounded-2xl bg-mist px-4 py-2.5">
                          <RoleAvatar role={membershipRoleKey(member.membership_role)} size="sm" label={roles(membershipRoleKey(member.membership_role))} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-ink">{member.user.name}</span>
                            <span className="block truncate text-xs text-ink/55">{member.user.email}</span>
                          </span>
                          <span className="text-xs font-semibold text-teal-brand">{roles(membershipRoleKey(member.membership_role))}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="mt-10">
          <SectionHeader icon={<ShieldIcon className="h-5 w-5 text-navy" />} title={t("platformOverview")} />
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <StatCard label={t("publicPaths")} value={String(paths.length)} />
            <StatCard
              label={t("organizations")}
              value={String(new Set(paths.map((path) => path.organization.id)).size)}
            />
            <StatCard label={t("founderReadyProjects")} value={String(projects?.public_founder_ready.length ?? 0)} />
          </div>
          <div className="mt-4">
            <EmptyNote text={t("platformComing")} />
          </div>
        </section>
      )}
    </main>
  );
}
