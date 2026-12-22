"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { fetchMe, switchContext, type CurrentUser } from "@/lib/auth";
import {
  completeLesson,
  enroll,
  fetchInstructorQueue,
  fetchMyLearning,
  fetchPaths,
  reviewSubmission,
  submitAssignment,
  type Enrollment,
  type LearningPath,
  type Lesson,
  type Submission,
} from "@/lib/learning";

export default function LearningPage() {
  const t = useTranslations("learning");
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [queue, setQueue] = useState<Submission[] | null>(null);
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const [me, publicPaths] = await Promise.all([fetchMe(), fetchPaths()]);
    setUser(me);
    setPaths(publicPaths);
    if (me) {
      const mine = await fetchMyLearning();
      setEnrollments(mine);
      const first = mine[0]?.cohort.learning_path.modules[0]?.lessons[0];
      setSelectedLesson((current) => current ?? first ?? null);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  const enrollment = enrollments[0];
  const instructorMemberships = user?.organization_memberships.filter(
    (item) => item.membership_role === "instructor",
  ) ?? [];

  async function act(action: () => Promise<void>, done: string) {
    try {
      await action();
      setMessage(done);
      await refresh();
    } catch {
      setMessage(t("error"));
    }
  }

  async function openQueue(organizationId: number) {
    try {
      await switchContext({ type: "organization", organization_id: organizationId, membership_role: "instructor" });
      setQueue(await fetchInstructorQueue());
    } catch {
      setMessage(t("error"));
    }
  }

  if (!loaded) return <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><p className="text-ink/60">{t("loading")}</p></main>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-sm text-ink/60">{t("subtitle")}</p>
      {message ? <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm font-medium text-teal-brand">{message}</p> : null}

      {!user ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
          <Link href="/login" className="mt-4 inline-block rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">{t("login")}</Link>
          <PathCards paths={paths} />
        </section>
      ) : null}

      {user && !enrollment ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <h2 className="text-xl font-bold text-navy">{t("availablePaths")}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {paths.map((path) => (
              <article key={path.id} className="rounded-3xl bg-mist p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-brand">{path.organization.name}</p>
                <h3 className="mt-1 text-lg font-bold text-ink">{path.title}</h3>
                <p className="mt-1 text-sm text-ink/70">{path.summary}</p>
                <p className="mt-2 text-sm font-medium text-navy">{t("attainableGate")}: {path.attainable_gate}</p>
                {path.cohorts?.filter((cohort) => cohort.status === "open").map((cohort) => (
                  <button
                    key={cohort.id}
                    type="button"
                    onClick={() => act(() => enroll(cohort.id), t("enrolled"))}
                    className="mt-3 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
                  >
                    {t("enroll")}: {cohort.name}
                  </button>
                ))}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {enrollment ? (
        <>
          <section className="mt-6 rounded-[1.75rem] bg-white p-5" aria-label={t("progress")}>
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-brand">{enrollment.cohort.name}</p>
                <h2 className="text-xl font-bold text-ink">{enrollment.cohort.learning_path.title}</h2>
              </div>
              <div className="min-w-48 flex-1">
                <div className="h-2.5 overflow-hidden rounded-full bg-mist">
                  <div className="h-full rounded-full bg-navy" style={{ width: `${enrollment.progress.percent}%` }} />
                </div>
                <p className="mt-1 text-xs text-ink/60">
                  {enrollment.progress.percent}% · {t("lessons")} {enrollment.progress.lessons_completed}/{enrollment.progress.lessons_total}
                  {" · "}{t("assignments")} {enrollment.progress.assignments_approved}/{enrollment.progress.assignments_total}
                </p>
              </div>
              <p className="rounded-2xl bg-mist px-4 py-2.5 text-sm font-medium text-ink">
                {enrollment.progress.completed
                  ? t("pathCompleted")
                  : `${t("nextMissing")}: ${enrollment.progress.next_missing?.module_title} — ${enrollment.progress.next_missing?.title}`}
              </p>
            </div>
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
            <aside className="scroll-area max-h-[75vh] overflow-y-auto rounded-[1.75rem] bg-white p-4">
              {enrollment.cohort.learning_path.modules.map((module) => (
                <div key={module.id} className="mb-4">
                  <h3 className="px-2 text-sm font-bold text-navy">{module.title}</h3>
                  <div className="mt-1 space-y-1">
                    {module.lessons.map((lesson) => {
                      const done = enrollment.completed_lesson_ids.includes(lesson.id);
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setSelectedLesson(lesson)}
                          className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm hover:bg-mist ${selectedLesson?.id === lesson.id ? "bg-mist font-semibold text-navy" : "text-ink/80"}`}
                        >
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${done ? "bg-teal-brand text-white" : "bg-mist text-ink/50"}`}>
                            {done ? "✓" : "·"}
                          </span>
                          {lesson.title}
                        </button>
                      );
                    })}
                    {module.assignments.map((assignment) => {
                      const latest = enrollment.submissions.find((item) => item.assignment_id === assignment.id);
                      return (
                        <p key={assignment.id} className="flex items-center gap-2 rounded-2xl px-3 py-2 text-sm text-ink/80">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${latest?.status === "approved" ? "bg-teal-brand" : "bg-amber-brand"}`} />
                          {assignment.title}
                          <span className="text-xs text-ink/50">{latest ? t(`status.${latest.status}`) : t("status.notSubmitted")}</span>
                        </p>
                      );
                    })}
                  </div>
                </div>
              ))}
            </aside>

            <section className="rounded-[1.75rem] bg-white p-6 sm:p-8">
              {selectedLesson ? (
                <>
                  <h2 className="text-2xl font-bold text-ink">{selectedLesson.title}</h2>
                  <p className="mt-3 leading-7 text-ink/75">{selectedLesson.content}</p>
                  <button
                    type="button"
                    onClick={() => act(async () => { await completeLesson(enrollment.id, selectedLesson.id); }, t("lessonCompleted"))}
                    className="mt-5 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    {t("completeLesson")}
                  </button>
                </>
              ) : null}

              <div className="mt-8 space-y-5">
                {enrollment.cohort.learning_path.modules.flatMap((module) => module.assignments).map((assignment) => {
                  const latest = enrollment.submissions.find((item) => item.assignment_id === assignment.id);
                  const review = latest?.reviews?.[latest.reviews.length - 1];
                  return (
                    <article key={assignment.id} className="rounded-3xl bg-mist p-5">
                      <h3 className="font-bold text-ink">{assignment.title}</h3>
                      <p className="mt-1 text-sm text-ink/70">{assignment.instructions}</p>
                      {latest ? (
                        <p className="mt-2 text-sm font-medium text-navy">
                          {t("latestSubmission")} v{latest.version} · {t(`status.${latest.status}`)}
                          {review?.feedback ? <span className="block font-normal text-ink/70">{t("instructorFeedback")}: {review.feedback}</span> : null}
                        </p>
                      ) : null}
                      <textarea
                        value={drafts[assignment.id] ?? ""}
                        onChange={(event) => setDrafts((current) => ({ ...current, [assignment.id]: event.target.value }))}
                        placeholder={t("submissionPlaceholder")}
                        rows={4}
                        className="mt-3 w-full rounded-2xl bg-white p-3 text-sm text-ink outline-none ring-navy/20 focus:ring-2"
                      />
                      <button
                        type="button"
                        onClick={() => act(() => submitAssignment(enrollment.id, assignment.id, drafts[assignment.id] ?? ""), t("submitted"))}
                        className="mt-3 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white"
                      >
                        {t("submitAssignment")}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      ) : null}

      {instructorMemberships.length > 0 ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <h2 className="text-xl font-bold text-navy">{t("instructorQueue")}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {instructorMemberships.map((membership) => (
              <button
                key={membership.id}
                type="button"
                onClick={() => openQueue(membership.organization_id)}
                className="rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy"
              >
                {membership.organization.name}
              </button>
            ))}
          </div>
          {queue !== null ? (
            queue.length === 0 ? (
              <p className="mt-4 text-sm text-ink/60">{t("queueEmpty")}</p>
            ) : (
              <div className="mt-4 space-y-4">
                {queue.map((submission) => (
                  <article key={submission.id} className="rounded-3xl bg-mist p-5">
                    <h3 className="font-bold text-ink">{submission.assignment?.title} · v{submission.version}</h3>
                    <p className="text-xs text-ink/60">{submission.user?.name} · {submission.user?.email}</p>
                    <p className="mt-2 text-sm leading-6 text-ink/80">{submission.content}</p>
                    <textarea
                      value={feedback[submission.id] ?? ""}
                      onChange={(event) => setFeedback((current) => ({ ...current, [submission.id]: event.target.value }))}
                      placeholder={t("feedbackPlaceholder")}
                      rows={2}
                      className="mt-3 w-full rounded-2xl bg-white p-3 text-sm text-ink outline-none ring-navy/20 focus:ring-2"
                    />
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => act(async () => { await reviewSubmission(submission.id, "approved", feedback[submission.id] ?? ""); setQueue((current) => current?.filter((item) => item.id !== submission.id) ?? null); }, t("reviewed"))}
                        className="rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white"
                      >
                        {t("approve")}
                      </button>
                      <button
                        type="button"
                        onClick={() => act(async () => { await reviewSubmission(submission.id, "revision_requested", feedback[submission.id] ?? ""); setQueue((current) => current?.filter((item) => item.id !== submission.id) ?? null); }, t("reviewed"))}
                        className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy"
                      >
                        {t("requestRevision")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          ) : null}
        </section>
      ) : null}
    </main>
  );
}

function PathCards({ paths }: { paths: LearningPath[] }) {
  const t = useTranslations("learning");
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      {paths.map((path) => (
        <article key={path.id} className="rounded-3xl bg-mist p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-brand">{path.organization.name}</p>
          <h3 className="mt-1 text-lg font-bold text-ink">{path.title}</h3>
          <p className="mt-1 text-sm text-ink/70">{path.summary}</p>
          <p className="mt-2 text-sm font-medium text-navy">{t("attainableGate")}: {path.attainable_gate}</p>
        </article>
      ))}
    </div>
  );
}
