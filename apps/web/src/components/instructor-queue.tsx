"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import { switchContext } from "@/lib/auth";
import { fetchInstructorQueue, reviewSubmission, type GradingQueue, type Submission } from "@/lib/learning";
import { fieldErrorsOf } from "@/lib/api-error";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { ArrowLeftIcon, BuildingIcon, CheckIcon, SearchIcon } from "./icons";
import { Select } from "./ui";
import { SubmissionContentView } from "./submission-content";

const TABS = ["pending", "approved", "revision_requested", "all"] as const;
type Tab = (typeof TABS)[number];

/**
 * Global grading queue: submissions across every course the instructor
 * teaches in the acting organization. Tabs by status, course/assignment
 * filters, learner search, oldest waiting first, one row per current
 * attempt. Review opens a two-pane screen with publish & next.
 */
export function InstructorQueue({
  user,
  controlledOrganizationId,
}: {
  user: CurrentUser;
  /** When set by the instructor workspace, the queue follows that organization and hides its own picker. */
  controlledOrganizationId?: number | null;
}) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const [ownOrganizationId, setOrganizationId] = useState<number | null>(null);
  const organizationId = controlledOrganizationId !== undefined ? controlledOrganizationId : ownOrganizationId;
  const [queue, setQueue] = useState<GradingQueue | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [courseId, setCourseId] = useState("");
  const [assignmentId, setAssignmentId] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("assignment") ?? "",
  );
  const [search, setSearch] = useState("");
  const [reviewing, setReviewing] = useState<Submission | null>(null);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const memberships = user.organization_memberships.filter((item) => item.membership_role === "instructor");

  const load = useCallback(async (filters: { status: Tab; courseId: string; assignmentId: string; search: string }) => {
    setQueue(await fetchInstructorQueue({
      status: filters.status,
      courseId: filters.courseId || undefined,
      assignmentId: filters.assignmentId || undefined,
      search: filters.search.trim() || undefined,
    }));
  }, []);

  useEffect(() => {
    setQueue(null);
    setReviewing(null);
  }, [organizationId]);

  useEffect(() => {
    if (organizationId === null) return;
    const timer = setTimeout(() => {
      load({ status: tab, courseId, assignmentId, search }).catch(() => setToast({ title: t("toastQueueLoadFailedTitle"), message: t("toastQueueLoadFailedMessage"), tone: "error" }));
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

  async function openQueue(orgId: number) {
    try {
      await switchContext({ type: "organization", organization_id: orgId, membership_role: "instructor" });
      setOrganizationId(orgId);
      setReviewing(null);
    } catch {
      setToast({ title: t("toastQueueOpenFailedTitle"), message: t("toastQueueOpenFailedMessage"), tone: "error" });
    }
  }

  async function review(decision: "approved" | "revision_requested", advance: boolean) {
    if (!reviewing) return;
    if (decision === "revision_requested" && feedback.trim().length < 3) {
      const message = feedback.trim() ? tv("feedbackForRevisionMinLength") : tv("enterFeedbackForRevision");
      setFeedbackError(message);
      setToast({ title: t("toastReviewFixTitle"), message, tone: "warning" });
      return;
    }
    setFeedbackError(null);
    const currentList = queue?.submissions ?? [];
    const index = currentList.findIndex((item) => item.id === reviewing.id);
    try {
      await reviewSubmission(reviewing.id, decision, feedback.trim());
      setToast(decision === "approved"
        ? { title: t("toastReviewApprovedTitle"), message: t("toastReviewApprovedMessage"), tone: "success" }
        : { title: t("toastRevisionRequestedTitle"), message: t("toastRevisionRequestedMessage"), tone: "success" });
      setFeedback("");
      await load({ status: tab, courseId, assignmentId, search });
      if (advance && tab === "pending") {
        setReviewing(currentList[index + 1] ?? currentList.find((item) => item.id !== reviewing.id) ?? null);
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
    }
  }

  const tabLabel: Record<Tab, string> = {
    pending: t("tabPending"), approved: t("tabApproved"),
    revision_requested: t("tabRevision"), all: t("tabAll"),
  };

  return (
    <section>
      <h2 className="text-xl font-bold text-navy">{t("gradingQueue")}</h2>
      <p className="mt-1 text-sm text-ink/60">{t("gradingSubtitle")}</p>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      {controlledOrganizationId === undefined ? (
      <div className="mt-4 flex flex-wrap gap-2">
        {memberships.map((membership) => (
          <button
            key={membership.id}
            type="button"
            onClick={() => openQueue(membership.organization_id)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${
              organizationId === membership.organization_id ? "bg-navy text-white" : "bg-mist text-navy"
            }`}
          >
            <BuildingIcon className="h-4 w-4" />
            {membership.organization.name}
          </button>
        ))}
      </div>
      ) : null}

      {organizationId !== null && queue === null && !reviewing ? (
        <div className="mt-5 space-y-2" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-14 animate-pulse rounded-2xl bg-white" />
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
                className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold ${
                  tab === item ? "bg-navy text-white" : "bg-mist text-navy hover:bg-navy/5"
                }`}
              >
                {tabLabel[item]}
                <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${tab === item ? "bg-white/20" : "bg-mist text-ink/55"}`}>
                  {queue.counts[item]}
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
                className="w-full rounded-full bg-white py-2.5 pl-10 pr-4 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
              />
            </label>
            <Select
              value={courseId}
              ariaLabel={t("filterCourse")}
              onChange={(value) => { setCourseId(value); setAssignmentId(""); }}
              options={[{ value: "", label: t("allCourses") }, ...queue.courses.map((c) => ({ value: String(c.id), label: c.title }))]}
            />
            <Select
              value={assignmentId}
              ariaLabel={t("filterAssignment")}
              onChange={setAssignmentId}
              options={[{ value: "", label: t("allAssignments") }, ...assignmentOptions]}
            />
          </div>

          {queue.submissions.length === 0 ? (
            <p className="mt-6 rounded-3xl bg-white px-5 py-6 text-center text-sm font-medium text-ink/65">
              {tab === "pending" ? t("queueDone") : t("queueEmpty")}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-3xl bg-white p-2">
              <table className="w-full min-w-[640px] text-left text-sm">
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
                  {queue.submissions.map((submission) => (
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
                        {submission.submitted_at ? new Date(submission.submitted_at).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          submission.status === "approved" ? "bg-teal-brand/10 text-teal-brand"
                            : submission.status === "revision_requested" ? "bg-amber-brand/20 text-amber-800"
                            : "bg-navy/10 text-navy"
                        }`}>
                          {t(`status.${submission.status}`)}
                        </span>
                        {submission.is_late ? (
                          <span className="ml-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                            {t("lateBadge")}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => { setReviewing(submission); setFeedback(""); setFeedbackError(null); }}
                          className="cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
                        >
                          {t("reviewSubmission")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      {reviewing ? (
        <div className="mt-5">
          <button type="button" onClick={() => setReviewing(null)} className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline">
            <ArrowLeftIcon className="h-4 w-4" /> {t("backToQueue")}
          </button>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-teal-brand">
            {reviewing.enrollment?.cohort?.learning_path?.title} · {reviewing.assignment?.module?.title}
          </p>
          <h3 className="mt-1 text-lg font-bold text-ink">{reviewing.assignment?.title}</h3>

          <div className="mt-4 grid items-start gap-5 lg:grid-cols-[1fr_360px]">
            <article className="rounded-3xl bg-white p-5">
              <p className="text-sm font-semibold text-ink">{reviewing.user?.name}</p>
              <p className="text-xs text-ink/55">
                {reviewing.user?.email} · {t("attempt", { version: reviewing.version })}
                {reviewing.submitted_at ? ` · ${t("submittedAt", { date: new Date(reviewing.submitted_at).toLocaleString() })}` : ""}
                {" · "}{t(`status.${reviewing.status}`)}
                {reviewing.is_late ? (
                  <span className="ml-2 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">{t("lateBadge")}</span>
                ) : null}
              </p>
              <div className="mt-3">
                <SubmissionContentView submission={reviewing} />
              </div>
              {(reviewing.reviews ?? []).length > 0 ? (
                <div className="mt-4 space-y-2">
                  {(reviewing.reviews ?? []).map((item) => (
                    <p key={item.id} className="rounded-2xl bg-mist p-3 text-sm text-ink/75">
                      <span className="font-semibold text-ink">{t(`status.${item.decision === "approved" ? "approved" : "revision_requested"}`)}</span>
                      {item.instructor?.name ? ` · ${item.instructor.name}` : ""}
                      {item.feedback ? <span className="mt-1 block">{item.feedback}</span> : null}
                    </p>
                  ))}
                </div>
              ) : null}
            </article>

            <div className="rounded-3xl bg-white p-5">
              <label htmlFor="review-feedback" className="text-sm font-semibold text-ink">{t("feedbackLabel")}</label>
              <textarea
                id="review-feedback"
                value={feedback}
                onChange={(event) => { setFeedback(event.target.value); if (feedbackError) setFeedbackError(null); }}
                placeholder={t("feedbackPlaceholder")}
                rows={4}
                aria-invalid={Boolean(feedbackError)}
                aria-describedby="review-feedback-error"
                className={`mt-2 w-full rounded-2xl bg-white p-3 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 ${feedbackError ? inputErrorRing : ""}`}
              />
              <FieldError id="review-feedback-error" message={feedbackError} />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => review("approved", true)} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white">
                  <CheckIcon className="h-4 w-4" />
                  {t("publishAndNext")}
                </button>
                <button type="button" onClick={() => review("approved", false)} className="cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy">
                  {t("approve")}
                </button>
                <button type="button" onClick={() => review("revision_requested", true)} className="cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-amber-800">
                  {t("requestRevision")}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
