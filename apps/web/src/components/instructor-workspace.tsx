"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import { Link } from "@/i18n/navigation";
import {
  fetchCourseLearners,
  fetchInstructorAssignments,
  fetchInstructorQueue,
  type CourseLearnersPayload,
  type GradingQueue,
  type InstructorAssignment,
} from "@/lib/learning";
import {
  TEACHING_SECTION_EVENT,
  isTeachingSection,
  selectTeachingSection,
  teachingSectionFromLocation,
  type TeachingSection,
} from "@/lib/space-sections";
import { Toast } from "./feedback";
import { ArrowRightIcon, BookIcon, SearchIcon } from "./icons";
import { AssignmentStatusBadge, InstructorAssignments, formatDateTime } from "./instructor-assignments";
import { InstructorQueue } from "./instructor-queue";
import { Select } from "./ui";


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
 * Assignments, Grading queue, Learners — chosen in the single Protected
 * sidebar (space-shell.tsx), never a second inner sidebar. The
 * organization scope is the
 * acting context already chosen in the role/organization switcher; this
 * workspace shows exactly that organization and never re-offers
 * organization switching. Organization admins get a view-only space.
 */
export function InstructorWorkspace({ user }: { user: CurrentUser }) {
  const t = useTranslations("learning");
  const [tab, setTab] = useState<TeachingSection>("overview");

  // Section comes from the sidebar via ?section= / the section event;
  // Back/forward re-reads the URL. Overview is the bare URL.
  useEffect(() => {
    setTab(teachingSectionFromLocation());
    const onSection = (event: Event) => {
      const detail = (event as CustomEvent<TeachingSection>).detail;
      if (isTeachingSection(detail)) setTab(detail);
    };
    const onPop = () => setTab(teachingSectionFromLocation());
    window.addEventListener(TEACHING_SECTION_EVENT, onSection);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener(TEACHING_SECTION_EVENT, onSection);
      window.removeEventListener("popstate", onPop);
    };
  }, []);
  const [assignments, setAssignments] = useState<InstructorAssignment[] | null>(null);
  const [queueCourses, setQueueCourses] = useState<GradingQueue["courses"]>([]);
  const [loadError, setLoadError] = useState(false);
  const [courseLearners, setCourseLearners] = useState<CourseLearnersPayload | null>(null);
  const [learnersError, setLearnersError] = useState(false);
  const [learnerCourseId, setLearnerCourseId] = useState("");
  const [learnerCohortId, setLearnerCohortId] = useState("");
  const [learnerStatus, setLearnerStatus] = useState("");
  const [learnerSearch, setLearnerSearch] = useState("");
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

  const loadLearners = useCallback(async () => {
    setLearnersError(false);
    try {
      setCourseLearners(await fetchCourseLearners({
        search: learnerSearch.trim() || undefined,
        courseId: learnerCourseId || undefined,
        cohortId: learnerCohortId || undefined,
        status: learnerStatus || undefined,
      }));
    } catch {
      setLearnersError(true);
      setToast({ title: t("toastLearnersLoadFailedTitle"), message: t("toastLearnersLoadFailedMessage"), tone: "error" });
    }
  }, [learnerSearch, learnerCourseId, learnerCohortId, learnerStatus, t]);

  useEffect(() => {
    if (organizationId === null || tab !== "learners") return;
    const timer = setTimeout(loadLearners, 250);
    return () => clearTimeout(timer);
  }, [organizationId, tab, loadLearners]);

  if (organizations.length === 0) return null;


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


  return (
    <section aria-label={t("workspaceTitle")}>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      {!isInstructor && selectedOrg ? (
        <p className="mb-4">
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-navy">{t("workspaceViewOnly")}</span>
        </p>
      ) : null}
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
                  <h3 className="mt-6 text-base font-bold text-navy">{t("overviewRecentAssignments")}</h3>
                  <section className="mt-3 rounded-[1.75rem] bg-white px-5 py-2 sm:px-6">
                    <ul className="divide-y divide-navy/5">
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
                      onClick={() => selectTeachingSection("assignments")}
                      className="mt-4 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                    >
                      {t("workspaceTabAssignments")}
                    </button>
                  </article>
                ))}
              </div>
            )
          ) : (
            <section aria-label={t("workspaceTabLearners")}>
              <h3 className="text-xl font-bold text-navy">{t("workspaceTabLearners")}</h3>
              <p className="mt-1 text-sm text-ink/60">{t("learnersTabHint")}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <label className="relative min-w-52 flex-1 sm:max-w-72">
                  <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
                  <input
                    value={learnerSearch}
                    onChange={(event) => setLearnerSearch(event.target.value)}
                    placeholder={t("searchLearner")}
                    aria-label={t("searchLearner")}
                    className="w-full rounded-full bg-white py-2.5 pl-10 pr-4 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
                  />
                </label>
                <Select
                  value={learnerCourseId}
                  ariaLabel={t("learnersSelectCourse")}
                  onChange={(value) => { setLearnerCourseId(value); setLearnerCohortId(""); }}
                  options={[
                    { value: "", label: t("learnersAllCourses") },
                    ...(courseLearners?.courses ?? []).map((course) => ({ value: String(course.id), label: course.title })),
                  ]}
                />
                <Select
                  value={learnerCohortId}
                  ariaLabel={t("colCohort")}
                  onChange={setLearnerCohortId}
                  options={[
                    { value: "", label: t("learnersAllCohorts") },
                    ...(courseLearners?.courses ?? [])
                      .filter((course) => !learnerCourseId || String(course.id) === learnerCourseId)
                      .flatMap((course) => course.cohorts.map((cohort) => ({
                        value: String(cohort.id),
                        label: learnerCourseId ? cohort.name : `${cohort.name} · ${course.title}`,
                      }))),
                  ]}
                />
                <Select
                  value={learnerStatus}
                  ariaLabel={t("filterStatus")}
                  onChange={setLearnerStatus}
                  options={[
                    { value: "", label: t("learnersAllStates") },
                    { value: "active", label: t("learnersActive") },
                    { value: "completed", label: t("filterCompleted") },
                  ]}
                />
              </div>
              {learnersError ? (
                <div className="mt-5 rounded-3xl bg-white px-5 py-6 text-center">
                  <p className="text-sm font-medium text-ink/70">{t("learnersLoadError")}</p>
                  <button type="button" onClick={loadLearners} className="mt-3 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                    {t("retry")}
                  </button>
                </div>
              ) : courseLearners === null ? (
                <div className="mt-5 space-y-2" aria-busy="true">
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="h-14 animate-pulse rounded-2xl bg-white" />
                  ))}
                </div>
              ) : (
                <>
                  <div className="mt-5 grid gap-4 sm:grid-cols-3">
                    {[
                      { label: t("learnersTotalCount"), value: courseLearners.counts.total },
                      { label: t("learnersActive"), value: courseLearners.counts.active },
                      { label: t("learnersCompletedCount"), value: courseLearners.counts.completed },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-[1.75rem] bg-white p-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{stat.label}</p>
                        <p className="mt-1 text-2xl font-bold text-ink">{stat.value}</p>
                      </div>
                    ))}
                  </div>
                  {courseLearners.learners.length === 0 ? (
                    <p className="mt-5 rounded-3xl bg-white px-5 py-6 text-center text-sm font-medium text-ink/65">{t("learnersEmpty")}</p>
                  ) : (
                    <div className="mt-5 overflow-x-auto rounded-3xl bg-white p-2">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead>
                          <tr className="text-xs uppercase tracking-wide text-ink/45">
                            <th className="px-3 py-2 font-semibold">{t("colLearner")}</th>
                            <th className="px-3 py-2 font-semibold">{t("colCourse")}</th>
                            <th className="px-3 py-2 font-semibold">{t("colCohort")}</th>
                            <th className="px-3 py-2 font-semibold">{t("filterStatus")}</th>
                            <th className="px-3 py-2 font-semibold">{t("colProgress")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {courseLearners.learners.map((learner) => (
                            <tr key={learner.enrollment_id} className="border-t border-navy/5">
                              <td className="px-3 py-3">
                                <span className="block font-semibold text-ink">{learner.user.name}</span>
                                <span className="block text-xs text-ink/50">{learner.user.email}</span>
                              </td>
                              <td className="px-3 py-3 text-ink/75">{learner.course.title ?? "—"}</td>
                              <td className="px-3 py-3 text-ink/75">{learner.cohort.name}</td>
                              <td className="px-3 py-3">
                                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${learner.enrollment_status === "completed" ? "bg-teal-brand/10 text-teal-brand" : "bg-navy/10 text-navy"}`}>
                                  {learner.enrollment_status === "completed" ? t("filterCompleted") : t("learnersActive")}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <span className="font-bold text-ink">{learner.progress_percent}%</span>
                                <span className="block text-xs text-ink/50">
                                  {t("learnersProgressDetail", {
                                    lessonsDone: learner.lessons_completed,
                                    lessonsTotal: learner.lessons_total,
                                    assignmentsDone: learner.assignments_approved,
                                    assignmentsTotal: learner.assignments_total,
                                  })}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
      </div>
    </section>
  );
}
