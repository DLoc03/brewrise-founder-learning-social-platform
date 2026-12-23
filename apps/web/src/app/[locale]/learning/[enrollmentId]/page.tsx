"use client";

import { CourseWorkspaceShell } from "@/components/skeletons";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, BuildingIcon, CheckIcon, SendIcon } from "@/components/icons";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { completeLesson, fetchMyLearning, submitAssignment, type Enrollment, type Lesson } from "@/lib/learning";

export default function CourseWorkspacePage() {
  const t = useTranslations("learning");
  const params = useParams<{ enrollmentId: string }>();
  const enrollmentId = Number(params.enrollmentId);
  const cached = readPageCache<{ user: CurrentUser | null; enrollment: Enrollment | null }>(`learning-course-${enrollmentId}`);
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(cached?.enrollment ?? null);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(Boolean(cached));

  const refresh = useCallback(async () => {
    const me = await fetchMe();
    setUser(me);
    if (me) {
      const mine = await fetchMyLearning();
      const current = mine.find((item) => item.id === enrollmentId) ?? null;
      setEnrollment(current);
      writePageCache(`learning-course-${enrollmentId}`, { user: me, enrollment: current });
      const first = current?.cohort.learning_path.modules[0]?.lessons[0];
      setSelectedLesson((previous) => previous ?? first ?? null);
    }
    setLoaded(true);
  }, [enrollmentId]);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  async function act(action: () => Promise<void>, done: string) {
    try {
      await action();
      setMessage(done);
      await refresh();
    } catch {
      setMessage(t("error"));
    }
  }

  if (!loaded) return <CourseWorkspaceShell backLabel={t("backToHub")} />;

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <Link href="/learning" className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy">
        <ArrowLeftIcon className="h-4 w-4" />
        {t("backToHub")}
      </Link>
      {message ? <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm font-medium text-teal-brand">{message}</p> : null}

      {!user ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
          <Link href="/login" className="mt-4 inline-block rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">{t("login")}</Link>
        </section>
      ) : null}

      {user && !enrollment ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("noCourses")}</p>
        </section>
      ) : null}

      {enrollment ? (
        <>
          <section className="mt-6 rounded-[1.75rem] bg-white p-5" aria-label={t("progress")}>
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
                  <BuildingIcon className="h-4 w-4" />
                  {enrollment.cohort.name} · {enrollment.cohort.learning_path.organization.name}
                </p>
                <h1 className="mt-1 text-xl font-bold text-ink">{enrollment.cohort.learning_path.title}</h1>
              </div>
              <div className="min-w-0 sm:min-w-48 flex-1">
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
                  <h2 className="px-2 text-sm font-bold text-navy">{module.title}</h2>
                  <div className="mt-1 space-y-1">
                    {module.lessons.map((lesson) => {
                      const done = enrollment.completed_lesson_ids.includes(lesson.id);
                      return (
                        <button key={lesson.id} type="button" onClick={() => setSelectedLesson(lesson)} className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm hover:bg-mist ${selectedLesson?.id === lesson.id ? "bg-mist font-semibold text-navy" : "text-ink/80"}`}>
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${done ? "bg-teal-brand text-white" : "bg-mist text-ink/50"}`}>
                            {done ? <CheckIcon className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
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
                  <button type="button" onClick={() => act(async () => { await completeLesson(enrollment.id, selectedLesson.id); }, t("lessonCompleted"))} className="mt-5 inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                    <CheckIcon className="h-4 w-4" />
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
                      <textarea value={drafts[assignment.id] ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [assignment.id]: event.target.value }))} placeholder={t("submissionPlaceholder")} rows={4} className="mt-3 w-full rounded-2xl bg-white p-3 text-sm text-ink outline-none ring-navy/20 focus:ring-2" />
                      <button type="button" onClick={() => act(() => submitAssignment(enrollment.id, assignment.id, drafts[assignment.id] ?? ""), t("submitted"))} className="mt-3 inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                        <SendIcon className="h-4 w-4" />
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
    </main>
  );
}
