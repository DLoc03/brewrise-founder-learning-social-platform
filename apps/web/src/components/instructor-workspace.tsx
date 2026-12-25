"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import { Link } from "@/i18n/navigation";
import {
  fetchInstructorAssignments,
  fetchInstructorQueue,
  type GradingQueue,
  type InstructorAssignment,
} from "@/lib/learning";
import { Toast } from "./feedback";
import { ArrowRightIcon, BookIcon, BuildingIcon, ChartIcon, FileIcon, GraduationIcon, UsersIcon } from "./icons";
import { AssignmentLearnersPanel, AssignmentStatusBadge, InstructorAssignments, formatDateTime } from "./instructor-assignments";
import { InstructorQueue } from "./instructor-queue";
import { Select } from "./ui";

const TABS = ["overview", "courses", "assignments", "queue", "learners"] as const;
type WorkspaceTab = (typeof TABS)[number];

type OrgOption = { organizationId: number; name: string; role: "instructor" | "organization_admin" };

function StatSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="min-h-[6.25rem] animate-pulse rounded-[1.75rem] bg-white p-5">
          <div className="h-3 w-1/2 rounded-full bg-mist" />
          <div className="mt-3 h-7 w-1/3 rounded-full bg-mist" />
        </div>
      ))}
    </div>
  );
}

/**
 * Teaching space sections: one job per section — Overview, My courses,
 * Assignments, Grading queue, Learners. The organization scope is the
 * acting context already chosen in the role/organization switcher; this
 * workspace shows exactly that organization and never re-offers
 * organization switching. Organization admins get a view-only space.
 */
export function InstructorWorkspace({ user }: { user: CurrentUser }) {
  const t = useTranslations("learning");
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [assignments, setAssignments] = useState<InstructorAssignment[] | null>(null);
  const [queueCourses, setQueueCourses] = useState<GradingQueue["courses"]>([]);
  const [loadError, setLoadError] = useState(false);
  const [learnerAssignmentId, setLearnerAssignmentId] = useState("");
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);

  const organizations = useMemo<OrgOption[]>(() => {
    const map = new Map<string, OrgOption>();
    for (const membership of user.organization_memberships) {
      if (membership.membership_role !== "instructor" && membership.membership_role !== "organization_admin") continue;
      map.set(`${membership.organization_id}:${membership.membership_role}`, {
        organizationId: membership.organization_id,
        name: membership.organization.name,
        role: membership.membership_role as OrgOption["role"],
      });
    }
    return [...map.values()];
  }, [user]);

  // Organization scope is the acting context from the switcher — shown
  // here, never re-chosen here. A context that does not match an
  // instructor/organization-admin membership opens nothing.
  const acting = user.acting_context;
  const selectedOrg =
    acting.type === "organization"
      ? (organizations.find(
          (org) => org.organizationId === acting.organization_id && org.role === acting.membership_role,
        ) ?? null)
      : null;
  const organizationId = selectedOrg?.organizationId ?? null;
  const isInstructor = selectedOrg?.role === "instructor";

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      // Wait for both payloads so overview/course counts paint once, fully.
      const [data, queue] = await Promise.all([
        fetchInstructorAssignments(),
        fetchInstructorQueue({ status: "all" }).catch(() => null),
      ]);
      setQueueCourses(queue?.courses ?? []);
      setAssignments(data.assignments);
      setLearnerAssignmentId((current) =>
        data.assignments.some((item) => String(item.id) === current)
          ? current
          : data.assignments[0]
            ? String(data.assignments[0].id)
            : "",
      );
    } catch {
      setLoadError(true);
      setToast({ title: t("workspaceLoadFailedTitle"), message: t("workspaceLoadFailedMessage"), tone: "error" });
    }
  }, [t]);

  useEffect(() => {
    if (organizationId === null) return;
    setAssignments(null);
    setQueueCourses([]);
    load();
  }, [organizationId, load]);

  if (organizations.length === 0) return null;

  const tabLabel: Record<WorkspaceTab, string> = {
    overview: t("workspaceTabOverview"),
    courses: t("workspaceTabCourses"),
    assignments: t("workspaceTabAssignments"),
    queue: t("workspaceTabQueue"),
    learners: t("workspaceTabLearners"),
  };
  const tabIcon: Record<WorkspaceTab, React.ReactNode> = {
    overview: <ChartIcon className="h-4 w-4 shrink-0" />,
    courses: <BookIcon className="h-4 w-4 shrink-0" />,
    assignments: <FileIcon className="h-4 w-4 shrink-0" />,
    queue: <GraduationIcon className="h-4 w-4 shrink-0" />,
    learners: <UsersIcon className="h-4 w-4 shrink-0" />,
  };

  const list = assignments ?? [];
  const courseIds = new Set([
    ...list.map((assignment) => assignment.module.learning_path.id),
    ...queueCourses.map((course) => course.id),
  ]);
  const cohortIds = new Set(list.flatMap((assignment) => assignment.cohorts.map((cohort) => cohort.id)));
  const overviewStats = [
    { label: t("overviewCourses"), value: courseIds.size },
    { label: t("overviewAssignments"), value: list.length },
    { label: t("overviewPublished"), value: list.filter((item) => item.status === "published").length },
    { label: t("overviewSubmissions"), value: list.reduce((sum, item) => sum + item.submissions_count, 0) },
    { label: t("overviewDrafts"), value: list.filter((item) => item.status === "draft").length },
    { label: t("overviewArchived"), value: list.filter((item) => item.status === "archived").length },
    { label: t("overviewCohorts"), value: cohortIds.size },
  ];

  const courses = [...courseIds].map((courseId) => {
    const courseAssignments = list.filter((assignment) => assignment.module.learning_path.id === courseId);
    const queueCourse = queueCourses.find((course) => course.id === courseId);
    const moduleIds = new Set([
      ...courseAssignments.map((assignment) => assignment.module.id),
      ...(queueCourse?.modules ?? []).map((module) => module.id),
    ]);
    const cohorts = new Map<number, string>();
    for (const assignment of courseAssignments) {
      for (const cohort of assignment.cohorts) cohorts.set(cohort.id, cohort.name);
    }
    return {
      id: courseId,
      title: queueCourse?.title ?? courseAssignments[0]?.module.learning_path.title ?? "",
      modulesCount: moduleIds.size,
      assignments: courseAssignments,
      cohorts: [...cohorts.values()],
    };
  });

  const learnerAssignment = list.find((assignment) => String(assignment.id) === learnerAssignmentId) ?? null;

  return (
    <section aria-label={t("workspaceTitle")}>
      <h2 className="text-xl font-bold text-navy">{t("workspaceTitle")}</h2>
      <p className="mt-1 text-sm text-ink/60">{t("workspaceSubtitle")}</p>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      {selectedOrg ? (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink/65">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-semibold text-navy">
            <BuildingIcon className="h-4 w-4" />
            {selectedOrg.name}
          </span>
          {!isInstructor ? (
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-navy">{t("workspaceViewOnly")}</span>
          ) : null}
        </p>
      ) : null}

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav
          aria-label={t("workspaceTitle")}
          className="scroll-area -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:rounded-[1.75rem] lg:bg-white lg:p-3 lg:pb-3"
        >
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              aria-current={tab === item ? "page" : undefined}
              onClick={() => setTab(item)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold lg:w-full lg:rounded-2xl ${
                tab === item ? "bg-navy text-white" : "bg-white text-navy hover:bg-mist lg:bg-transparent"
              }`}
            >
              {tabIcon[item]}
              {tabLabel[item]}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {organizationId === null ? (
            <section className="rounded-[1.75rem] bg-white p-6">
              <p className="text-sm leading-6 text-ink/70">{t("workspaceSelectOrganization")}</p>
              <Link
                href="/me/switch/instructor"
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
              >
                {t("workspaceChooseOrganization")}
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </section>
          ) : tab === "assignments" ? (
            <InstructorAssignments key={organizationId} canManageHint={isInstructor} />
          ) : tab === "queue" ? (
            isInstructor ? (
              <InstructorQueue key={organizationId} user={user} controlledOrganizationId={organizationId} />
            ) : (
              <section className="rounded-[1.75rem] bg-white p-6">
                <h3 className="text-lg font-bold text-navy">{t("gradingQueue")}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/65">{t("workspaceViewOnlyNote")}</p>
              </section>
            )
          ) : loadError ? (
            <div className="rounded-[1.75rem] bg-white p-6 text-center">
              <p className="text-sm font-medium text-ink/70">{t("assignmentsLoadError")}</p>
              <button type="button" onClick={load} className="mt-3 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                {t("retry")}
              </button>
            </div>
          ) : assignments === null ? (
            <StatSkeleton />
          ) : tab === "overview" ? (
            <div>
              {list.length === 0 ? (
                <p className="rounded-[1.75rem] bg-white p-6 text-sm leading-6 text-ink/70">{t("overviewEmpty")}</p>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {overviewStats.map((stat) => (
                      <div key={stat.label} className="min-h-[6.25rem] rounded-[1.75rem] bg-white p-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{stat.label}</p>
                        <p className="mt-1 text-2xl font-bold text-ink">{stat.value}</p>
                      </div>
                    ))}
                  </div>
                  <section className="mt-5 rounded-[1.75rem] bg-white p-5 sm:p-6">
                    <h3 className="text-base font-bold text-navy">{t("overviewRecentAssignments")}</h3>
                    <ul className="mt-3 divide-y divide-navy/5">
                      {list.slice(0, 5).map((assignment) => (
                        <li key={assignment.id} className="flex flex-wrap items-center gap-2 py-3">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-ink">{assignment.title}</span>
                            <span className="block text-xs text-ink/50">
                              {assignment.module.learning_path.title} · {assignment.module.title}
                              {assignment.due_at ? ` · ${t("dueLabel")}: ${formatDateTime(assignment.due_at)}` : ""}
                            </span>
                          </span>
                          <AssignmentStatusBadge status={assignment.status} />
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              )}
            </div>
          ) : tab === "courses" ? (
            courses.length === 0 ? (
              <p className="rounded-[1.75rem] bg-white p-6 text-sm leading-6 text-ink/70">{t("coursesEmpty")}</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {courses.map((course) => (
                  <article key={course.id} className="rounded-[1.75rem] bg-white p-5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
                      <BookIcon className="h-4 w-4" /> {selectedOrg?.name}
                    </p>
                    <h3 className="mt-2 text-lg font-bold text-ink">{course.title}</h3>
                    <p className="mt-2 text-sm text-ink/60">
                      {t("courseModulesCount", { count: course.modulesCount })} ·{" "}
                      {t("courseAssignmentsCount", { count: course.assignments.length })}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(["draft", "published", "archived"] as const).map((status) => (
                        <span key={status} className="inline-flex items-center gap-1.5">
                          <AssignmentStatusBadge status={status} />
                          <span className="text-xs font-semibold text-ink/55">
                            {course.assignments.filter((item) => item.status === status).length}
                          </span>
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-sm text-ink/60">
                      {t("courseCohortsLabel")}: {course.cohorts.length > 0 ? course.cohorts.join(" · ") : t("courseNoCohorts")}
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab("assignments")}
                      className="mt-4 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                    >
                      {t("workspaceTabAssignments")}
                    </button>
                  </article>
                ))}
              </div>
            )
          ) : (
            <section className="rounded-[1.75rem] bg-white p-5 sm:p-6" aria-label={t("workspaceTabLearners")}>
              <h3 className="text-lg font-bold text-navy">{t("workspaceTabLearners")}</h3>
              <p className="mt-1 text-sm text-ink/60">{t("learnersTabHint")}</p>
              {list.length === 0 ? (
                <p className="mt-4 rounded-3xl bg-mist px-5 py-6 text-center text-sm font-medium text-ink/65">
                  {t("learnersNoAssignments")}
                </p>
              ) : (
                <>
                  <div className="mt-4">
                    <Select
                      value={learnerAssignmentId}
                      ariaLabel={t("learnersSelectAssignment")}
                      onChange={setLearnerAssignmentId}
                      options={list.map((assignment) => ({
                        value: String(assignment.id),
                        label: `${assignment.title} · ${assignment.module.learning_path.title}`,
                      }))}
                    />
                  </div>
                  {learnerAssignment ? (
                    <AssignmentLearnersPanel key={learnerAssignment.id} assignment={learnerAssignment} />
                  ) : null}
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
