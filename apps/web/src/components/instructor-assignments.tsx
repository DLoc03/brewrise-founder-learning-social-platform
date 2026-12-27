"use client";

/**
 * Bước 2: compact assignment list — one row per assignment, grouped by
 * course then chapter. Each row shows the real applied deadline per
 * class, distinct learners submitted x/y, and pending reviews when
 * above zero; labels are limited to draft/archived/optional.
 * Lifecycle and delete live in the ⋯ menu. Creating happens on the
 * assignments/new page; ordering lessons/chapters/assignments moved
 * to the course page (Bước 3). Organization admins stay view-only.
 */
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatInstructorDateTime } from "@/lib/instructor-datetime";
import { isDueWithinDays } from "@/lib/instructor-todo";
import {
  assignmentDeadlineSummary,
  classDeadlines,
  pendingReviews,
  submittedLearners,
  totalLearners,
} from "@/lib/instructor-assignment-row";
import {
  deleteInstructorAssignment,
  fetchAssignmentLearners,
  fetchInstructorAssignments,
  transitionInstructorAssignment,
  type AssignmentLearner,
  type InstructorAssignment,
} from "@/lib/learning";
import { Toast } from "./feedback";
import { ClockIcon, FileIcon, PlusIcon, SearchIcon, UsersIcon } from "./icons";
import { InstructorMenu, type InstructorMenuItem } from "./instructor-menu";
import { ConfirmDialog, Select } from "./ui";

type ToastState = { title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null;

export const instructorCard =
  "rounded-3xl bg-white";

export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}

export function AssignmentStatusBadge({ status }: { status: InstructorAssignment["status"] }) {
  const t = useTranslations("learning");
  const tone =
    status === "published"
      ? "bg-teal-brand/10 text-teal-brand"
      : status === "archived"
        ? "bg-mist text-ink/55"
        : "bg-amber-brand/20 text-amber-800";
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{t(`assignmentStatus.${status}`)}</span>
  );
}

/** Submitted / not-submitted learners for one assignment, with search + filters. */
export function AssignmentLearnersPanel({
  assignment,
  detail = false,
  fixedCohortId,
}: {
  assignment: InstructorAssignment;
  detail?: boolean;
  /** Pin the list to one class (class detail); hides the class filter. */
  fixedCohortId?: string;
}) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const [learners, setLearners] = useState<AssignmentLearner[] | null>(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [cohortId, setCohortId] = useState(fixedCohortId ?? "");
  const [toast, setToast] = useState<ToastState>(null);

  const load = useCallback(async () => {
    setError(false);
    try {
      setLearners(
        await fetchAssignmentLearners(assignment.id, {
          search: search.trim() || undefined,
          cohortId: cohortId || undefined,
          state: state || undefined,
        }),
      );
    } catch {
      setError(true);
      setToast({ title: t("toastLearnersLoadFailedTitle"), message: t("toastLearnersLoadFailedMessage"), tone: "error" });
    }
  }, [assignment.id, search, cohortId, state, t]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <div>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1 sm:max-w-72">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchLearner")}
            aria-label={t("searchLearner")}
            className="w-full rounded-full border border-navy/15 bg-white py-2.5 pl-10 pr-4 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
          />
        </label>
        <Select
          value={state}
          ariaLabel={t("filterStatus")}
          onChange={setState}
          options={[
            { value: "", label: t("learnersAllStates") },
            { value: "submitted", label: t("learnersSubmitted") },
            { value: "not_submitted", label: t("learnersNotSubmitted") },
          ]}
        />
        {fixedCohortId ? null : (
          <Select
            value={cohortId}
            ariaLabel={t("detailColClass")}
            onChange={setCohortId}
            options={[
              { value: "", label: t("filterAll") },
              ...assignment.cohorts.map((cohort) => ({ value: String(cohort.id), label: cohort.name })),
            ]}
          />
        )}
      </div>

      {error ? (
        <div className="mt-4 rounded-2xl bg-mist px-4 py-5 text-center">
          <p className="text-sm font-medium text-ink/70">{t("learnersLoadError")}</p>
          <button type="button" onClick={load} className="mt-3 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {t("retry")}
          </button>
        </div>
      ) : learners === null ? (
        <div className="mt-4 space-y-2" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-12 animate-pulse rounded-2xl bg-mist" />
          ))}
        </div>
      ) : learners.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-mist px-4 py-5 text-center text-sm font-medium text-ink/65">{t("learnersEmpty")}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink/45">
                <th className="px-3 py-2 font-semibold">{t("colLearner")}</th>
                <th className="px-3 py-2 font-semibold">{t("detailColClass")}</th>
                <th className="px-3 py-2 font-semibold">{t("filterStatus")}</th>
                <th className="px-3 py-2 font-semibold">{t("colAttempts")}</th>
                <th className="px-3 py-2 font-semibold">{t("colSubmitted")}</th>{detail ? <th className="px-3 py-2 font-semibold"><span className="sr-only">{t("detailGrade")}</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {learners.map((learner) => (
                <tr key={learner.enrollment_id} className="border-t border-navy/5">
                  <td className="px-3 py-3">
                    <span className="block font-semibold text-ink">{learner.user.name}</span>
                    <span className="block text-xs text-ink/50">{learner.user.email}</span>
                  </td>
                  <td className="px-3 py-3 text-ink/75">
                    {learner.cohort.name}
                    {learner.enrollment_status === "completed" ? (
                      <span className="mt-1 block w-fit rounded-full bg-teal-brand/10 px-2 py-0.5 text-[11px] font-bold text-teal-brand">
                        {t("filterCompleted")}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        learner.state === "not_submitted"
                          ? "bg-mist text-ink/55"
                          : learner.latest_status === "approved"
                            ? "bg-teal-brand/10 text-teal-brand"
                            : learner.latest_status === "revision_requested"
                              ? "bg-amber-brand/20 text-amber-800"
                              : "bg-navy/10 text-navy"
                      }`}
                    >
                      {learner.state === "not_submitted"
                        ? t("learnersNotSubmitted")
                        : learner.latest_status
                          ? t(`status.${learner.latest_status}`)
                          : t("learnersSubmitted")}
                    </span>
                    {learner.state === "submitted" ? (
                      <span
                        className={`ml-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          learner.is_late ? "bg-red-100 text-red-700" : "bg-teal-brand/10 text-teal-brand"
                        }`}
                      >
                        {learner.is_late ? t("lateBadge") : t("onTimeBadge")}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-ink/75">{learner.attempts_used}</td>
                  <td className="px-3 py-3 text-ink/65">{formatInstructorDateTime(learner.submitted_at, locale) ?? "—"}</td>
                  {detail ? (
                    <td className="px-3 py-3 text-right">
                      {learner.can_grade && learner.state === "submitted" ? (
                        <Link href={`/me/instructor?section=queue&assignment=${assignment.id}`} className="inline-flex cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10">
                          {t("detailGrade")}
                        </Link>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type AssignmentFilter = "all" | "needs-grading" | "due-soon" | "draft" | "archived";

function filterFromLocation(): AssignmentFilter {
  if (typeof window === "undefined") return "all";
  const params = new URLSearchParams(window.location.search);
  const filter = params.get("filter");
  if (filter === "needs-grading" || filter === "due-soon" || filter === "draft" || filter === "archived") return filter;
  // Links from before Bước 2 carried ?status=draft|archived.
  const status = params.get("status");
  if (status === "draft" || status === "archived") return status;
  return "all";
}

function AssignmentsSkeleton() {
  return (
    <div className="mt-5 space-y-4" aria-busy="true">
      {[0, 1].map((index) => (
        <div key={index} className={`${instructorCard} animate-pulse p-5`}>
          <div className="h-4 w-2/5 rounded-full bg-navy/10" />
          <div className="mt-4 space-y-3">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-10 rounded-2xl bg-mist" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function InstructorAssignments({ canManageHint }: { canManageHint: boolean }) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const [assignments, setAssignments] = useState<InstructorAssignment[] | null>(null);
  const [payloadCanManage, setPayloadCanManage] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [courseId, setCourseId] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("course") ?? "",
  );
  const [filter, setFilter] = useState<AssignmentFilter>(filterFromLocation);
  // Filters live on the URL so Back from a detail page restores them.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (courseId) url.searchParams.set("course", courseId);
    else url.searchParams.delete("course");
    if (filter !== "all") url.searchParams.set("filter", filter);
    else url.searchParams.delete("filter");
    url.searchParams.delete("status");
    window.history.replaceState(null, "", url);
  }, [courseId, filter]);
  const [deleteTarget, setDeleteTarget] = useState<InstructorAssignment | null>(null);
  const [toast, setToast] = useState<ToastState>(null);

  const canManage = payloadCanManage ?? canManageHint;

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const data = await fetchInstructorAssignments();
      setAssignments(data.assignments);
      setPayloadCanManage(
        data.can_manage ?? data.assignments.find((item) => item.can_manage !== undefined)?.can_manage ?? null,
      );
    } catch {
      setLoadError(true);
      setToast({ title: t("toastAssignmentsLoadFailedTitle"), message: t("toastAssignmentsLoadFailedMessage"), tone: "error" });
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const courses = useMemo(() => {
    const map = new Map<number, string>();
    for (const assignment of assignments ?? []) {
      map.set(assignment.module.learning_path.id, assignment.module.learning_path.title);
    }
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [assignments]);

  // Course -> chapter -> one row per assignment, chapter order kept by
  // sort_order; empty chapters/courses disappear under a filter.
  const grouped = useMemo(() => {
    const matches = (assignment: InstructorAssignment) => {
      if (courseId && String(assignment.module.learning_path.id) !== courseId) return false;
      if (filter === "needs-grading") return pendingReviews(assignment) > 0;
      if (filter === "due-soon") {
        const entries = classDeadlines(assignment);
        return entries.length > 0
          ? entries.some((entry) => isDueWithinDays(entry.date))
          : isDueWithinDays(assignment.due_at);
      }
      if (filter === "draft") return assignment.status === "draft";
      if (filter === "archived") return assignment.status === "archived";
      return true;
    };
    const courseMap = new Map<
      number,
      { pathId: number; pathTitle: string; chapters: Array<{ moduleId: number; moduleTitle: string; assignments: InstructorAssignment[] }> }
    >();
    for (const assignment of assignments ?? []) {
      if (!matches(assignment)) continue;
      const path = assignment.module.learning_path;
      if (!courseMap.has(path.id)) courseMap.set(path.id, { pathId: path.id, pathTitle: path.title, chapters: [] });
      const course = courseMap.get(path.id)!;
      let chapter = course.chapters.find((item) => item.moduleId === assignment.module.id);
      if (!chapter) {
        chapter = { moduleId: assignment.module.id, moduleTitle: assignment.module.title, assignments: [] };
        course.chapters.push(chapter);
      }
      chapter.assignments.push(assignment);
    }
    for (const course of courseMap.values()) {
      for (const chapter of course.chapters) {
        chapter.assignments.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
      }
    }
    return [...courseMap.values()];
  }, [assignments, courseId, filter]);

  function replaceAssignment(updated: InstructorAssignment) {
    setAssignments((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)));
  }

  async function transition(assignment: InstructorAssignment, action: "publish" | "archive" | "reopen") {
    try {
      replaceAssignment(await transitionInstructorAssignment(assignment.id, action));
      const copy = {
        publish: [t("toastAssignmentPublishedTitle"), t("toastAssignmentPublishedMessage")],
        archive: [t("toastAssignmentArchivedTitle"), t("toastAssignmentArchivedMessage")],
        reopen: [t("toastAssignmentReopenedTitle"), t("toastAssignmentReopenedMessage")],
      }[action];
      setToast({ title: copy[0], message: copy[1], tone: "success" });
    } catch {
      setToast({ title: t("toastAssignmentActionFailedTitle"), message: t("toastAssignmentActionFailedMessage"), tone: "error" });
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteInstructorAssignment(deleteTarget.id);
      setAssignments((current) => (current ?? []).filter((item) => item.id !== deleteTarget.id));
      setToast({ title: t("toastAssignmentDeletedTitle"), message: t("toastAssignmentDeletedMessage"), tone: "success" });
    } catch {
      setToast({ title: t("toastAssignmentDeleteFailedTitle"), message: t("toastAssignmentDeleteFailedMessage"), tone: "error" });
    } finally {
      setDeleteTarget(null);
    }
  }

  function rowMenu(assignment: InstructorAssignment): { items: InstructorMenuItem[]; note?: string } {
    const items: InstructorMenuItem[] = [];
    if (assignment.status === "draft") {
      items.push({ label: t("assignmentPublish"), onClick: () => transition(assignment, "publish") });
    }
    if (assignment.status === "published") {
      items.push({ label: t("assignmentArchive"), onClick: () => transition(assignment, "archive") });
    }
    if (assignment.status === "archived") {
      items.push({ label: t("assignmentReopen"), onClick: () => transition(assignment, "reopen") });
    }
    const locked = assignment.has_submissions ?? assignment.submissions_count > 0;
    if (!locked) {
      items.push({ label: t("assignmentDelete"), danger: true, onClick: () => setDeleteTarget(assignment) });
    }
    return { items, note: locked ? t("assignmentDeleteBlocked") : undefined };
  }

  const fromQuery = `section=assignments${courseId ? `&course=${courseId}` : ""}${filter !== "all" ? `&filter=${filter}` : ""}`;

  return (
    <section aria-label={t("assignmentsTitle")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-navy">{t("assignmentsTitle")}</h2>
          <p className="mt-1 text-sm text-ink/60">{t("assignmentsSubtitle")}</p>
          {!canManage ? (
            <p className="mt-2 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-navy">
              {t("workspaceViewOnly")}
            </p>
          ) : null}
        </div>
        {canManage ? (
          <Link
            href={`/me/instructor/assignments/new${courseId ? `?course=${courseId}` : ""}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy/90"
          >
            <PlusIcon className="h-4 w-4" /> {t("assignmentCreate")}
          </Link>
        ) : null}
      </div>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      {!canManage ? <p className="mt-3 text-sm text-ink/60">{t("workspaceViewOnlyNote")}</p> : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("filterStatus")}>
          {(
            [
              ["all", t("filterAll")],
              ["needs-grading", t("filterNeedsGrading")],
              ["due-soon", t("filterDueSoon")],
              ["draft", t("assignmentStatus.draft")],
              ["archived", t("assignmentStatus.archived")],
            ] as Array<[AssignmentFilter, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${
                filter === value
                  ? "bg-navy text-white"
                  : "bg-white text-navy hover:bg-mist"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Select
          value={courseId}
          ariaLabel={t("filterCourse")}
          onChange={setCourseId}
          options={[{ value: "", label: t("allCourses") }, ...courses.map((course) => ({ value: String(course.id), label: course.title }))]}
        />
      </div>

      {loadError ? (
        <div className={`${instructorCard} mt-5 px-5 py-6 text-center`}>
          <p className="text-sm font-medium text-ink/70">{t("assignmentsLoadError")}</p>
          <button type="button" onClick={load} className="mt-3 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {t("retry")}
          </button>
        </div>
      ) : assignments === null ? (
        <AssignmentsSkeleton />
      ) : grouped.length === 0 ? (
        <p className={`${instructorCard} mt-5 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
          {t("assignmentsEmpty")}
        </p>
      ) : (
        grouped.map((course) => (
          <section key={course.pathId} className={`${instructorCard} mt-5 p-5 sm:p-6`} aria-label={course.pathTitle}>
            <h3 className="text-base font-bold text-navy">{course.pathTitle}</h3>
            {course.chapters.map((chapter) => (
              <div key={chapter.moduleId} className="mt-4 rounded-3xl bg-mist p-3 sm:p-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-ink/45">{chapter.moduleTitle}</h4>
                <ul className="mt-2 space-y-2">
                  {chapter.assignments.map((assignment) => {
                    const deadline = assignmentDeadlineSummary(assignment);
                    const pending = pendingReviews(assignment);
                    const manage = assignment.can_manage ?? canManage;
                    const menu = rowMenu(assignment);
                    const deadlineTitle = deadline.entries
                      .map(
                        (entry) =>
                          `${entry.className}: ${formatInstructorDateTime(entry.date, locale) ?? t("noDeadline")}`,
                      )
                      .join("\n");
                    return (
                      <li key={assignment.id} className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Link
                              href={`/me/instructor/assignments/${assignment.id}?from=${encodeURIComponent(fromQuery)}`}
                              className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 truncate text-sm font-semibold text-ink underline-offset-4 hover:text-navy hover:underline"
                            >
                              <FileIcon className="h-4 w-4 shrink-0 text-navy" />
                              <span className="truncate">{assignment.title}</span>
                            </Link>
                            {assignment.status === "draft" || assignment.status === "archived" ? (
                              <AssignmentStatusBadge status={assignment.status} />
                            ) : null}
                            {!assignment.required ? (
                              <span className="rounded-full bg-mist px-2.5 py-1 text-xs font-bold text-ink/55">
                                {t("optionalBadge")}
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink/60">
                            <span
                              className="inline-flex items-center gap-1"
                              title={deadline.entries.length > 1 ? deadlineTitle : undefined}
                            >
                              <ClockIcon className="h-4 w-4 shrink-0" />
                              {deadline.date
                                ? `${deadline.className ? `${deadline.className}: ` : ""}${formatInstructorDateTime(deadline.date, locale)}${deadline.otherClasses > 0 ? ` · ${t("assignmentDeadlineMoreClasses", { count: deadline.otherClasses })}` : ""}`
                                : t("noDeadline")}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <UsersIcon className="h-4 w-4 shrink-0" />
                              {t("assignmentSubmittedOf", {
                                submitted: submittedLearners(assignment),
                                total: totalLearners(assignment),
                              })}
                            </span>
                            {pending > 0 ? (
                              <span className="rounded-full bg-navy/10 px-2.5 py-0.5 text-xs font-bold text-navy">
                                {t("detailPendingCount", { count: pending })}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        {manage ? (
                          <InstructorMenu
                            label={`${t("detailMoreActions")}: ${assignment.title}`}
                            items={menu.items}
                            note={menu.note}
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        ))
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t("assignmentDeleteConfirmTitle")}
        confirmLabel={t("assignmentDelete")}
        cancelLabel={t("cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      >
        {deleteTarget ? t("assignmentDeleteConfirmMessage", { title: deleteTarget.title }) : ""}
      </ConfirmDialog>
    </section>
  );
}
