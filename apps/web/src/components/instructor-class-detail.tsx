"use client";

/**
 * One class, one URL (Bước 4): tabs Học viên / Bài tập / Chấm bài / Hạn nộp (Option B hub).
 * Bài tập shows submitted vs not-submitted for this class and can
 * expand the shared submitted/not learner list pinned to this class.
 * Hạn nộp edits this class's deadline override per assignment via
 * the shared cohort-deadline API. Organization admins read view-only.
 */
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api-error";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import {
  formatInstructorDateTime,
  fromInstructorLocalInput,
  toInstructorLocalInput,
} from "@/lib/instructor-datetime";
import {
  fetchInstructorClass,
  setCohortDeadline,
  type InstructorAssignment,
  type InstructorClassDetail as ClassDetailPayload,
} from "@/lib/learning";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { BookIcon, ChartIcon, ClockIcon, FileIcon, GraduationIcon, UsersIcon } from "./icons";
import {
  AssignmentLearnersPanel,
  AssignmentStatusBadge,
  instructorCard,
} from "./instructor-assignments";
import { SlowLearnerBadge } from "./instructor-learners";
import { CompletionPreservedNote } from "./progress-note";
import { InstructorGradebook } from "./instructor-gradebook";
import { InstructorQueue } from "./instructor-queue";
import { btnOutline } from "./ui";

type Tab = "learners" | "assignments" | "grading" | "gradebook" | "deadlines";
type ToastState = { title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null;

const inputClass =
  "min-h-11 w-full rounded-2xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-ink outline-none ring-navy/20 focus:ring-2 sm:max-w-72";

function overrideOf(assignment: InstructorAssignment, classId: number): string | null {
  const cohort = (assignment.cohorts ?? []).find((item) => item.id === classId);
  if (cohort?.override_due_at) return cohort.override_due_at;
  return (assignment.cohort_deadlines ?? []).find((item) => item.cohort_id === classId)?.due_at ?? null;
}

function appliedOf(assignment: InstructorAssignment, classId: number): string | null {
  if (assignment.class_applied_due_at) return assignment.class_applied_due_at;
  const cohort = (assignment.cohorts ?? []).find((item) => item.id === classId);
  return cohort?.applied_due_at ?? overrideOf(assignment, classId) ?? assignment.due_at ?? null;
}

export function InstructorClassDetail({ classId }: { classId: number }) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const [data, setData] = useState<ClassDetailPayload | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "notFound" | "error">("loading");
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "learners";
    const value = new URLSearchParams(window.location.search).get("tab");
    return value === "assignments" || value === "grading" || value === "gradebook" || value === "deadlines" ? value : "learners";
  });
  const [expandedAssignmentId, setExpandedAssignmentId] = useState<number | null>(null);
  const [deadlineInputs, setDeadlineInputs] = useState<Record<number, string>>({});
  const [deadlineErrors, setDeadlineErrors] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const [user, setUser] = useState<CurrentUser | null>(null);
  useEffect(() => { fetchMe().then(setUser).catch(() => setUser(null)); }, []);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const payload = await fetchInstructorClass(classId);
      setData(payload);
      setDeadlineInputs(
        Object.fromEntries(
          (payload.assignments ?? []).map((assignment) => [
            assignment.id,
            toInstructorLocalInput(overrideOf(assignment, classId)),
          ]),
        ),
      );
      setLoadState("ready");
    } catch (error) {
      setLoadState(error instanceof ApiError && error.status === 404 ? "notFound" : "error");
    }
  }, [classId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "learners") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  }, [tab]);

  async function saveDeadline(assignment: InstructorAssignment, clear: boolean) {
    const raw = clear ? "" : (deadlineInputs[assignment.id] ?? "");
    if (raw && !fromInstructorLocalInput(raw)) {
      setDeadlineErrors((current) => ({ ...current, [assignment.id]: t("detailClassDeadlineInvalid") }));
      return;
    }
    setDeadlineErrors((current) => ({ ...current, [assignment.id]: "" }));
    setSavingId(assignment.id);
    try {
      const updated = await setCohortDeadline(assignment.id, classId, fromInstructorLocalInput(raw));
      setData((current) =>
        current
          ? {
              ...current,
              assignments: current.assignments.map((item) =>
                item.id === assignment.id ? { ...item, ...updated } : item,
              ),
            }
          : current,
      );
      setDeadlineInputs((current) => ({
        ...current,
        [assignment.id]: toInstructorLocalInput(overrideOf(updated, classId)),
      }));
      setToast(
        clear
          ? { title: t("toastClassDeadlineClearedTitle"), message: t("toastClassDeadlineClearedMessage"), tone: "success" }
          : { title: t("toastClassDeadlineSavedTitle"), message: t("toastClassDeadlineSavedMessage"), tone: "success" },
      );
    } catch {
      setToast({ title: t("toastClassDeadlineFailedTitle"), message: t("toastClassDeadlineFailedMessage"), tone: "error" });
    } finally {
      setSavingId(null);
    }
  }

  if (loadState === "loading") {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-5 w-56 animate-pulse rounded-full bg-navy/10" />
        <div className={`${instructorCard} min-h-32 animate-pulse p-5 sm:p-6`} />
        <div className={`${instructorCard} min-h-48 animate-pulse p-5 sm:p-6`} />
      </div>
    );
  }

  if (loadState !== "ready" || !data) {
    return (
      <div className={`${instructorCard} p-6 text-center`}>
        <h2 className="text-lg font-bold text-ink">
          {loadState === "notFound" ? t("classNotFoundTitle") : t("classLoadError")}
        </h2>
        {loadState === "notFound" ? <p className="mt-2 text-sm text-ink/65">{t("classNotFoundMessage")}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {loadState === "error" ? (
            <button type="button" onClick={load} className="min-h-11 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
              {t("retry")}
            </button>
          ) : null}
          <Link href="/me/instructor/classes" className={btnOutline}>
            {t("classDetailBack")}
          </Link>
        </div>
      </div>
    );
  }

  const item = data.class;
  const canManage = data.can_manage ?? false;
  const pending = item.pending_reviews_count ?? item.counts?.pending_reviews ?? null;
  const assignments = data.assignments ?? [];
  const learners = data.learners ?? [];

  return (
    <section aria-label={item.name}>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <nav aria-label="breadcrumb" className="mt-4 text-sm text-ink/60">
        <Link href="/me/instructor/classes" className="cursor-pointer font-semibold text-navy underline-offset-4 hover:underline">
          {t("classesTitle")}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{item.name}</span>
      </nav>

      <div className={`${instructorCard} mt-3 p-5 sm:p-6`}>
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
          <BookIcon className="h-4 w-4 shrink-0" />
          {data.course?.title ? (
            <Link href={`/me/instructor/courses/${data.course.id}`} className="truncate underline-offset-4 hover:underline">
              {data.course.title}
            </Link>
          ) : (
            <span className="truncate">{item.course.title ?? "—"}</span>
          )}
        </p>
        <h2 className="mt-2 text-xl font-bold text-ink">{item.name}</h2>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink/60">
          <span className="inline-flex items-center gap-1">
            <UsersIcon className="h-4 w-4 shrink-0" />
            {t("courseLearnersCount", { count: item.learners_count ?? item.counts?.learners ?? learners.length })}
          </span>
          <span>{t("classAvgProgress", { percent: Math.round(item.average_progress_percent ?? 0) })}</span>
          {pending !== null && pending > 0 ? (
            <span className="rounded-full bg-navy/10 px-2.5 py-0.5 text-xs font-bold text-navy">
              {t("detailPendingCount", { count: pending })}
            </span>
          ) : null}
          {(item.slow_learners_count ?? 0) > 0 ? (
            <span className="rounded-full bg-amber-brand/20 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              {t("classSlowLearners", { count: item.slow_learners_count })}
            </span>
          ) : null}
        </p>
        {!canManage ? (
          <p className="mt-3">
            <span className="rounded-full bg-mist px-3 py-1 text-xs font-bold text-navy">{t("workspaceViewOnly")}</span>
            <span className="ml-2 text-sm text-ink/60">{t("workspaceViewOnlyNote")}</span>
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={item.name}>
        {(
          [
            ["learners", t("classTabLearners"), <UsersIcon key="i" className="h-4 w-4 shrink-0" />],
            ["assignments", t("classTabAssignments"), <FileIcon key="i" className="h-4 w-4 shrink-0" />],
            ["grading", t("classTabGrading"), <GraduationIcon key="i" className="h-4 w-4 shrink-0" />],
            ["gradebook", t("classTabGradebook"), <ChartIcon key="i" className="h-4 w-4 shrink-0" />],
            ["deadlines", t("detailTabDeadline"), <ClockIcon key="i" className="h-4 w-4 shrink-0" />],
          ] as Array<[Tab, string, ReactNode]>
        ).map(([value, label, icon]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === value
                ? "bg-navy text-white"
                : "bg-white text-navy hover:bg-mist"
            }`}
          >
            {icon}
            {label}
            {value === "grading" && pending ? (
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tab === value ? "bg-white/20" : "bg-mist text-ink/55"}`}>{pending}</span>
            ) : null}
          </button>
        ))}
      </div>

      {tab === "learners" ? (
        learners.length === 0 ? (
          <p className={`${instructorCard} mt-4 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
            {t("classLearnersEmpty")}
          </p>
        ) : (
          <div className={`${instructorCard} mt-4 overflow-x-auto p-2`}>
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-ink/45">
                  <th className="px-3 py-2 font-semibold">{t("colLearner")}</th>
                  <th className="px-3 py-2 font-semibold">{t("filterStatus")}</th>
                  <th className="px-3 py-2 font-semibold">{t("colProgress")}</th>
                </tr>
              </thead>
              <tbody>
                {learners.map((learner) => (
                  <tr key={learner.enrollment_id} className="border-t border-navy/5">
                    <td className="px-3 py-3">
                      <span className="block font-semibold text-ink">{learner.user.name}</span>
                      <span className="block text-xs text-ink/50">{learner.user.email}</span>
                      {learner.is_slow ? (
                        <span className="mt-1.5 block">
                          <SlowLearnerBadge reasons={learner.slow_reasons} />
                          {(learner.overdue_assignments ?? []).length > 0 ? (
                            <span className="mt-1 block text-xs text-amber-800">
                              {t("slowOverdueAssignments", {
                                titles: learner.overdue_assignments.map((row) => row.title).join(" · "),
                              })}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          learner.completed || learner.enrollment_status === "completed"
                            ? "bg-teal-brand/10 text-teal-brand"
                            : "bg-navy/10 text-navy"
                        }`}
                      >
                        {learner.completed || learner.enrollment_status === "completed"
                          ? t("filterCompleted")
                          : t("learnersActive")}
                      </span>
                      {learner.pending_submissions_count > 0 ? (
                        <span className="ml-1.5 rounded-full bg-navy/10 px-2.5 py-1 text-xs font-bold text-navy">
                          {t("detailPendingCount", { count: learner.pending_submissions_count })}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-bold text-ink">
                        {learner.completion_preserved
                          ? t("completionPreservedTitle")
                          : `${learner.progress_percent}%`}
                      </span>
                      <CompletionPreservedNote
                        progress={{
                          percent: learner.progress_percent,
                          completed: learner.completed,
                          completion_preserved: learner.completion_preserved,
                          new_required_count: learner.new_required_count,
                          current_percent: learner.current_percent, 
                        }}
                      />
                      <span className="block text-xs text-ink/50">
                        {t("learnersProgressDetail", {
                          lessonsDone: learner.lessons_completed,
                          lessonsTotal: learner.lessons_total,
                          assignmentsDone: learner.assignments_approved,
                          assignmentsTotal: learner.assignments_total,
                        })}
                      </span>
                      {learner.last_activity_at ? (
                        <span className="block text-xs text-ink/50">
                          {t("learnersLastActivity", {
                            date: formatInstructorDateTime(learner.last_activity_at, locale) ?? "—",
                          })}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : tab === "assignments" ? (
        assignments.length === 0 ? (
          <p className={`${instructorCard} mt-4 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
            {t("classAssignmentsEmpty")}
          </p>
        ) : (
          <section className={`${instructorCard} mt-4 p-5 sm:p-6`} aria-label={t("classTabAssignments")}>
            <ul className="divide-y divide-navy/5">
              {assignments.map((assignment) => {
                const counts = assignment.class_counts;
                const submitted = counts?.learners_submitted ?? assignment.learners_submitted_count ?? 0;
                const total = counts?.learners_total ?? assignment.learners_total ?? learners.length;
                const notSubmitted = counts?.learners_not_submitted ?? Math.max(0, total - submitted);
                const applied = appliedOf(assignment, classId);
                const expanded = expandedAssignmentId === assignment.id;
                return (
                  <li key={assignment.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/me/instructor/assignments/${assignment.id}?tab=submissions&from=${encodeURIComponent("section=assignments")}`}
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
                          <span className="inline-flex items-center gap-1">
                            <ClockIcon className="h-4 w-4 shrink-0" />
                            {applied ? formatInstructorDateTime(applied, locale) : t("noDeadline")}
                          </span>
                          <span>
                            {t("learnersSubmitted")}: {submitted}/{total} · {t("learnersNotSubmitted")}: {notSubmitted}
                          </span>
                          {(counts?.pending_learners ?? 0) > 0 ? (
                            <span className="rounded-full bg-navy/10 px-2.5 py-0.5 text-xs font-bold text-navy">
                              {t("detailPendingCount", { count: counts?.pending_learners ?? 0 })}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpandedAssignmentId(expanded ? null : assignment.id)}
                        className="min-h-11 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                      >
                        {expanded ? t("hideLearners") : t("viewLearners")}
                      </button>
                    </div>
                    {expanded ? (
                      <AssignmentLearnersPanel assignment={assignment} fixedCohortId={String(classId)} detail />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        )
      ) : tab === "gradebook" ? (
        <InstructorGradebook classId={classId} />
      ) : tab === "grading" ? (
        <div className="mt-4">
          {user ? (
            <InstructorQueue user={user} controlledOrganizationId={item.organization_id} fixedClassId={classId} />
          ) : (
            <div className={`${instructorCard} h-32 animate-pulse`} aria-busy="true" />
          )}
        </div>
      ) : (
        <section className={`${instructorCard} mt-4 p-5 sm:p-6`} aria-label={t("detailTabDeadline")}>
          <p className="text-sm text-ink/60">{t("classDeadlineHint")}</p>
          {assignments.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-mist px-4 py-3 text-sm text-ink/60">{t("classAssignmentsEmpty")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-navy/5">
              {assignments.map((assignment) => {
                const override = overrideOf(assignment, classId);
                const applied = appliedOf(assignment, classId);
                const error = deadlineErrors[assignment.id];
                return (
                  <li key={assignment.id} className="py-4">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-ink">{assignment.title}</span>
                      {assignment.status === "draft" || assignment.status === "archived" ? (
                        <AssignmentStatusBadge status={assignment.status} />
                      ) : null}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-ink/60">
                      <span>
                        {applied
                          ? t("classDeadlineApplied", { date: formatInstructorDateTime(applied, locale) ?? "—" })
                          : t("noDeadline")}
                      </span>
                      <span>
                        {assignment.due_at
                          ? t("classDeadlineDefault", { date: formatInstructorDateTime(assignment.due_at, locale) ?? "—" })
                          : t("noDeadline")}
                      </span>
                      {!override ? <span className="font-medium text-navy">{t("detailClassDefault")}</span> : null}
                    </p>
                    {canManage ? (
                      <div className="mt-2.5">
                        <label htmlFor={`class-deadline-${assignment.id}`} className="text-sm font-semibold text-ink">
                          {t("classDeadlineOverride")}
                        </label>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <input
                            id={`class-deadline-${assignment.id}`}
                            type="datetime-local"
                            value={deadlineInputs[assignment.id] ?? ""}
                            onChange={(event) =>
                              setDeadlineInputs((current) => ({ ...current, [assignment.id]: event.target.value }))
                            }
                            aria-invalid={Boolean(error)}
                            aria-describedby={`class-deadline-${assignment.id}-error`}
                            className={`${inputClass} ${error ? inputErrorRing : ""}`}
                          />
                          <button
                            type="button"
                            disabled={savingId === assignment.id}
                            onClick={() => saveDeadline(assignment, false)}
                            className="min-h-11 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {t("detailSaveClassDeadline")}
                          </button>
                          {override ? (
                            <button
                              type="button"
                              disabled={savingId === assignment.id}
                              onClick={() => saveDeadline(assignment, true)}
                              className="min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold text-navy underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {t("detailClearClassDeadline")}
                            </button>
                          ) : null}
                        </div>
                        <FieldError id={`class-deadline-${assignment.id}-error`} message={error || null} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
