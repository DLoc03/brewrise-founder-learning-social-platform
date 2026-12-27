"use client";

/**
 * Chấm bài queue (Bước 5): submissions across every course in the
 * acting organization. Tabs by status, course/assignment filters,
 * learner search, oldest waiting first. Opening a row shows the
 * assignment prompt (collapsible), the current attempt and the
 * attempt history with earlier feedback. Graded rows — and every
 * row for organization admins (can_grade=false) — open read-only
 * as "Xem lại" with no grading buttons. Grading actions:
 * Đạt và sang bài kế (the one primary), Đạt, Yêu cầu sửa
 * (revision also advances to the next pending submission).
 */
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import { switchContext } from "@/lib/auth";
import { fieldErrorsOf } from "@/lib/api-error";
import { formatInstructorDateTime } from "@/lib/instructor-datetime";
import { canGradeSubmission } from "@/lib/instructor-todo";
import { fetchInstructorQueue, reviewSubmission, type GradingQueue, type Submission } from "@/lib/learning";
import { PENDING_REVIEWS_EVENT } from "@/lib/space-sections";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { ArrowLeftIcon, BuildingIcon, CheckIcon, ChevronDownIcon, SearchIcon } from "./icons";
import { instructorCard } from "./instructor-assignments";
import { Select } from "./ui";
import { SubmissionContentView } from "./submission-content";

const TABS = ["pending", "approved", "revision_requested", "all"] as const;
type Tab = (typeof TABS)[number];
type ToastState = { title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null;

function StatusBadge({ submission }: { submission: Submission }) {
  const t = useTranslations("learning");
  return (
    <>
      <span
        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
          submission.status === "approved"
            ? "bg-teal-brand/10 text-teal-brand"
            : submission.status === "revision_requested"
              ? "bg-amber-brand/20 text-amber-800"
              : "bg-navy/10 text-navy"
        }`}
      >
        {t(`status.${submission.status}`)}
      </span>
      {submission.is_late ? (
        <span className="ml-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
          {t("lateBadge")}
        </span>
      ) : null}
    </>
  );
}

function ReviewsList({ submission }: { submission: Submission }) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const reviews = submission.reviews ?? [];
  if (reviews.length === 0) {
    return <p className="mt-3 text-sm text-ink/55">{t("queueNoFeedback")}</p>;
  }
  return (
    <div className="mt-3 space-y-2">
      {reviews.map((item) => (
        <p key={item.id} className="rounded-2xl bg-mist p-3 text-sm text-ink/75">
          <span className="font-semibold text-ink">
            {t(`status.${item.decision === "approved" ? "approved" : "revision_requested"}`)}
          </span>
          {item.instructor?.name ? ` · ${item.instructor.name}` : ""}
          {item.created_at ? ` · ${formatInstructorDateTime(item.created_at, locale)}` : ""}
          {item.feedback ? <span className="mt-1 block whitespace-pre-wrap">{item.feedback}</span> : null}
        </p>
      ))}
    </div>
  );
}

export function InstructorQueue({
  user,
  controlledOrganizationId,
  fixedClassId,
}: {
  user: CurrentUser;
  /** When set by the instructor workspace, the queue follows that organization and hides its own picker. */
  controlledOrganizationId?: number | null;
  /** Option B: embedded in Lớp học hub, pinned to one class; same queue/data as the cross-class shortcut. */
  fixedClassId?: number;
}) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const locale = useLocale();
  const [ownOrganizationId, setOrganizationId] = useState<number | null>(null);
  const organizationId = controlledOrganizationId !== undefined ? controlledOrganizationId : ownOrganizationId;
  const [queue, setQueue] = useState<GradingQueue | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<Tab>("pending");
  const [courseId, setCourseId] = useState("");
  const [assignmentId, setAssignmentId] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("assignment") ?? "",
  );
  const [search, setSearch] = useState("");
  const [reviewing, setReviewing] = useState<Submission | null>(null);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const memberships = user.organization_memberships.filter(
    (item) => item.membership_role === "instructor" || item.membership_role === "organization_admin",
  );

  const load = useCallback(
    async (filters: { status: Tab; courseId: string; assignmentId: string; search: string }) => {
      setQueue(
        await fetchInstructorQueue({
          status: fixedClassId ? "all" : filters.status,
          courseId: filters.courseId || undefined,
          assignmentId: filters.assignmentId || undefined,
          search: filters.search.trim() || undefined,
        }),
      );
      setLoadError(false);
    },
    [fixedClassId],
  );

  useEffect(() => {
    setQueue(null);
    setReviewing(null);
    setLoadError(false);
  }, [organizationId]);

  useEffect(() => {
    if (organizationId === null) return;
    const timer = setTimeout(() => {
      load({ status: tab, courseId, assignmentId, search }).catch(() => {
        setLoadError(true);
        setToast({ title: t("toastQueueLoadFailedTitle"), message: t("toastQueueLoadFailedMessage"), tone: "error" });
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [organizationId, tab, courseId, assignmentId, search, load, t]);

  const assignmentOptions = useMemo(() => {
    const courses = queue?.courses ?? [];
    const scoped = courseId ? courses.filter((c) => String(c.id) === courseId) : courses;
    return scoped.flatMap((course) =>
      (course.modules ?? []).flatMap((module) =>
        (module.assignments ?? []).map((a) => ({ value: String(a.id), label: `${a.title} · ${course.title}` })),
      ),
    );
  }, [queue, courseId]);

  if (memberships.length === 0) return null;

  async function openQueue(orgId: number, role: string) {
    try {
      await switchContext({ type: "organization", organization_id: orgId, membership_role: role });
      setOrganizationId(orgId);
      setReviewing(null);
    } catch {
      setToast({ title: t("toastQueueOpenFailedTitle"), message: t("toastQueueOpenFailedMessage"), tone: "error" });
    }
  }

  async function review(decision: "approved" | "revision_requested", advance: boolean) {
    if (!reviewing || busy) return;
    if (decision === "revision_requested" && feedback.trim().length < 3) {
      const message = feedback.trim() ? tv("feedbackForRevisionMinLength") : tv("enterFeedbackForRevision");
      setFeedbackError(message);
      setToast({ title: t("toastReviewFixTitle"), message, tone: "warning" });
      return;
    }
    setFeedbackError(null);
    const currentList = (queue?.submissions ?? []).filter((item) => !fixedClassId || item.enrollment?.cohort?.id === fixedClassId);
    const index = currentList.findIndex((item) => item.id === reviewing.id);
    setBusy(true);
    try {
      await reviewSubmission(reviewing.id, decision, feedback.trim());
      window.dispatchEvent(new Event(PENDING_REVIEWS_EVENT));
      setToast(
        decision === "approved"
          ? { title: t("toastReviewApprovedTitle"), message: t("toastReviewApprovedMessage"), tone: "success" }
          : { title: t("toastRevisionRequestedTitle"), message: t("toastRevisionRequestedMessage"), tone: "success" },
      );
      setFeedback("");
      await load({ status: tab, courseId, assignmentId, search });
      if (advance && tab === "pending") {
        const next =
          currentList.slice(index + 1).find((item) => canGradeSubmission(item, queue?.can_manage)) ??
          currentList.find((item) => item.id !== reviewing.id && canGradeSubmission(item, queue?.can_manage)) ??
          null;
        setReviewing(next);
      } else {
        setReviewing(null);
      }
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (fields.feedback) {
        const message = feedback.trim() ? tv("feedbackForRevisionMinLength") : tv("enterFeedbackForRevision");
        setFeedbackError(message);
        setToast({ title: t("toastReviewFixTitle"), message, tone: "warning" });
      } else {
        setToast({ title: t("toastReviewFailedTitle"), message: t("toastReviewFailedMessage"), tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  }

  const tabLabel: Record<Tab, string> = {
    pending: t("tabPending"),
    approved: t("tabApproved"),
    revision_requested: t("tabRevision"),
    all: t("tabAll"),
  };

  const reviewingCanGrade = reviewing ? canGradeSubmission(reviewing, queue?.can_manage) : false;
  const history = reviewing
    ? [...(reviewing.attempt_history ?? [])]
        .filter((attempt) => attempt.id !== reviewing.id)
        .sort((a, b) => a.version - b.version)
    : [];

  const classSubmissions = fixedClassId
    ? (queue?.submissions ?? []).filter((item) => item.enrollment?.cohort?.id === fixedClassId)
    : (queue?.submissions ?? []);
  const visibleSubmissions = fixedClassId
    ? classSubmissions.filter((item) => tab === "all" || item.status === (tab === "pending" ? "submitted" : tab))
    : classSubmissions;
  const displayCounts = fixedClassId
    ? {
        pending: classSubmissions.filter((item) => item.status === "submitted").length,
        approved: classSubmissions.filter((item) => item.status === "approved").length,
        revision_requested: classSubmissions.filter((item) => item.status === "revision_requested").length,
        all: classSubmissions.length,
      }
    : queue?.counts;

  return (
    <section aria-label={t("gradingQueue")}>
      {fixedClassId ? null : (
        <>
          <h2 className="text-xl font-bold text-navy">{t("gradingQueue")}</h2>
          <p className="mt-1 text-sm text-ink/60">{t("gradingSubtitle")}</p>
        </>
      )}
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      {controlledOrganizationId === undefined ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {memberships.map((membership) => (
            <button
              key={membership.id}
              type="button"
              onClick={() => openQueue(membership.organization_id, membership.membership_role)}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${
                organizationId === membership.organization_id ? "bg-navy text-white" : "bg-mist text-navy"
              }`}
            >
              <BuildingIcon className="h-4 w-4" />
              {membership.organization.name}
            </button>
          ))}
        </div>
      ) : null}

      {organizationId !== null && loadError && !reviewing ? (
        <div className={`${instructorCard} mt-5 px-5 py-6 text-center`}>
          <p className="text-sm font-medium text-ink/70">{t("toastQueueLoadFailedMessage")}</p>
          <button
            type="button"
            onClick={() => load({ status: tab, courseId, assignmentId, search }).catch(() => setLoadError(true))}
            className="mt-3 min-h-11 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
          >
            {t("retry")}
          </button>
        </div>
      ) : organizationId !== null && queue === null && !reviewing ? (
        <div className="mt-5 space-y-2" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className={`${instructorCard} h-14 animate-pulse`} />
          ))}
        </div>
      ) : null}

      {organizationId !== null && queue !== null && !reviewing ? (
        <>
          <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label={t("gradingQueue")}>
            {TABS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={tab === item}
                onClick={() => setTab(item)}
                className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${
                  tab === item
                    ? "bg-navy text-white"
                    : "bg-white text-navy hover:bg-mist"
                }`}
              >
                {tabLabel[item]}
                <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${tab === item ? "bg-white/20" : "bg-mist text-ink/55"}`}>
                  {displayCounts?.[item] ?? 0}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label className="relative min-w-52 flex-1 sm:max-w-72">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("searchLearner")}
                aria-label={t("searchLearner")}
                className="min-h-11 w-full rounded-full border border-navy/15 bg-white py-2.5 pl-10 pr-4 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
              />
            </label>
            {fixedClassId ? null : (
            <Select
              value={courseId}
              ariaLabel={t("filterCourse")}
              onChange={(value) => {
                setCourseId(value);
                setAssignmentId("");
              }}
              options={[{ value: "", label: t("allCourses") }, ...queue.courses.map((c) => ({ value: String(c.id), label: c.title }))]}
            />
            )}
            <Select
              value={assignmentId}
              ariaLabel={t("filterAssignment")}
              onChange={setAssignmentId}
              options={[{ value: "", label: t("allAssignments") }, ...assignmentOptions]}
            />
          </div>

          {visibleSubmissions.length === 0 ? (
            <p className={`${instructorCard} mt-6 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
              {tab === "pending" ? t("queueDone") : t("queueEmpty")}
            </p>
          ) : (
            <div className={`${instructorCard} mt-4 overflow-x-auto p-2`}>
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-ink/45">
                    <th className="px-3 py-2 font-semibold">{t("colLearner")}</th>
                    <th className="px-3 py-2 font-semibold">{t("colAssignment")}</th>
                    <th className="px-3 py-2 font-semibold">{t("colCourse")}</th>
                    <th className="px-3 py-2 font-semibold">{t("colSubmitted")}</th>
                    <th className="px-3 py-2 font-semibold">{t("colStatus")}</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {visibleSubmissions.map((submission) => {
                    const gradeable = canGradeSubmission(submission, queue.can_manage);
                    return (
                      <tr key={submission.id} className="border-t border-navy/5 hover:bg-mist/60">
                        <td className="px-3 py-3">
                          <span className="block font-semibold text-ink">{submission.user?.name}</span>
                          <span className="block text-xs text-ink/50">{submission.user?.email}</span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="block font-medium text-ink">{submission.assignment?.title}</span>
                          <span className="block text-xs text-ink/50">
                            {submission.assignment?.module?.title} · {t("attempt", { version: submission.version })}
                          </span>
                          {(submission.attachments ?? []).length > 0 || (submission.links ?? []).length > 0 ? (
                            <span className="mt-1 flex flex-wrap gap-1">
                              {(submission.attachments ?? []).length > 0 ? (
                                <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-ink/60">
                                  {t("attachmentsLabel")}: {(submission.attachments ?? []).length}
                                </span>
                              ) : null}
                              {(submission.links ?? []).length > 0 ? (
                                <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-ink/60">
                                  {t("linksLabel")}: {(submission.links ?? []).length}
                                </span>
                              ) : null}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-ink/75">
                          {submission.enrollment?.cohort?.learning_path?.title}
                          <span className="block text-xs text-ink/50">{submission.enrollment?.cohort?.name}</span>
                        </td>
                        <td className="px-3 py-3 text-ink/65">
                          {formatInstructorDateTime(submission.submitted_at, locale) ?? "—"}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge submission={submission} />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewing(submission);
                              setFeedback("");
                              setFeedbackError(null);
                            }}
                            className="min-h-11 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                          >
                            {gradeable ? t("reviewSubmission") : t("viewSubmission")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      {reviewing ? (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => setReviewing(null)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline"
          >
            <ArrowLeftIcon className="h-4 w-4" /> {t("backToQueue")}
          </button>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-teal-brand">
            {reviewing.enrollment?.cohort?.learning_path?.title} · {reviewing.assignment?.module?.title}
            {reviewing.enrollment?.cohort?.name ? ` · ${reviewing.enrollment.cohort.name}` : ""}
          </p>
          <h3 className="mt-1 text-lg font-bold text-ink">{reviewing.assignment?.title}</h3>

          {reviewing.assignment?.instructions ? (
            <details className={`${instructorCard} group mt-4 p-5`}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-bold text-navy [&::-webkit-details-marker]:hidden">
                {t("queueInstructions")}
                <ChevronDownIcon className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink/75">
                {reviewing.assignment.instructions}
              </p>
            </details>
          ) : null}

          <div className="mt-4 grid items-start gap-5 lg:grid-cols-[1fr_360px]">
            <div className="min-w-0 space-y-4">
              <article className={`${instructorCard} p-5`}>
                <p className="text-sm font-semibold text-ink">{reviewing.user?.name}</p>
                <p className="mt-0.5 text-xs text-ink/55">
                  {reviewing.user?.email} · {t("attempt", { version: reviewing.version })}
                  {reviewing.submitted_at
                    ? ` · ${t("submittedAt", { date: formatInstructorDateTime(reviewing.submitted_at, locale) ?? "—" })}`
                    : ""}
                </p>
                <p className="mt-2">
                  <StatusBadge submission={reviewing} />
                </p>
                <div className="mt-3">
                  <SubmissionContentView submission={reviewing} />
                </div>
                <ReviewsList submission={reviewing} />
              </article>

              {history.length > 0 ? (
                <section className={`${instructorCard} p-5`} aria-label={t("queueAttemptHistory")}>
                  <h4 className="text-sm font-bold text-navy">{t("queueAttemptHistory")}</h4>
                  <div className="mt-2 divide-y divide-navy/5">
                    {history.map((attempt) => (
                      <article key={attempt.id} className="py-4">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                          {t("attempt", { version: attempt.version })}
                          <StatusBadge submission={attempt} />
                          {attempt.submitted_at ? (
                            <span className="text-xs font-medium text-ink/55">
                              {formatInstructorDateTime(attempt.submitted_at, locale)}
                            </span>
                          ) : null}
                        </p>
                        <div className="mt-2">
                          <SubmissionContentView submission={attempt} />
                        </div>
                        <ReviewsList submission={attempt} />
                      </article>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>

            {reviewingCanGrade ? (
              <div className={`${instructorCard} p-5`}>
                <label htmlFor="review-feedback" className="text-sm font-semibold text-ink">
                  {t("feedbackLabel")}
                </label>
                <textarea
                  id="review-feedback"
                  value={feedback}
                  onChange={(event) => {
                    setFeedback(event.target.value);
                    if (feedbackError) setFeedbackError(null);
                  }}
                  placeholder={t("feedbackPlaceholder")}
                  rows={4}
                  aria-invalid={Boolean(feedbackError)}
                  aria-describedby="review-feedback-error"
                  className={`mt-2 w-full rounded-2xl border border-navy/15 bg-white p-3 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 ${feedbackError ? inputErrorRing : ""}`}
                />
                <FieldError id="review-feedback-error" message={feedbackError} />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => review("approved", true)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-brand/90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <CheckIcon className="h-4 w-4" />
                    {t("publishAndNext")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => review("approved", false)}
                    className="min-h-11 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {t("approve")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => review("revision_requested", true)}
                    className="min-h-11 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-brand/20 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {t("requestRevision")}
                  </button>
                </div>
              </div>
            ) : (
              <div className={`${instructorCard} p-5`}>
                <p>
                  <span className="rounded-full bg-mist px-3 py-1 text-xs font-bold text-navy">
                    {t("workspaceViewOnly")}
                  </span>
                </p>
                <p className="mt-3 text-sm leading-6 text-ink/65">{t("queueReadOnlyNote")}</p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
