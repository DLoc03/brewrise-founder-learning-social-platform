"use client";

import { CourseWorkspaceShell } from "@/components/skeletons";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, BuildingIcon, CheckIcon, FileIcon, LockIcon, PlayIcon, SendIcon } from "@/components/icons";
import { FieldError, Toast, inputErrorRing } from "@/components/feedback";
import { fieldErrorsOf } from "@/lib/api-error";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import {
  completeLesson, fetchMyLearning, submitAssignment,
  type Assignment, type Enrollment, type Lesson,
} from "@/lib/learning";

type Selection = { kind: "lesson"; lesson: Lesson } | { kind: "assignment"; assignment: Assignment; moduleId: number };

export default function CourseWorkspacePage() {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const params = useParams<{ enrollmentId: string }>();
  const enrollmentId = Number(params.enrollmentId);
  const cached = readPageCache<{ user: CurrentUser | null; enrollment: Enrollment | null }>(`learning-course-${enrollmentId}`);
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(cached?.enrollment ?? null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  const [loaded, setLoaded] = useState(Boolean(cached));

  const refresh = useCallback(async () => {
    const me = await fetchMe();
    setUser(me);
    if (me) {
      const mine = await fetchMyLearning();
      const current = mine.find((item) => item.id === enrollmentId) ?? null;
      setEnrollment(current);
      writePageCache(`learning-course-${enrollmentId}`, { user: me, enrollment: current });
      setSelected((previous) => {
        if (previous || !current) return previous;
        const locked = new Set(current.locked_lesson_ids ?? []);
        for (const module of current.cohort.learning_path.modules) {
          for (const lesson of module.lessons) {
            if (!current.completed_lesson_ids.includes(lesson.id) && !locked.has(lesson.id)) {
              return { kind: "lesson", lesson };
            }
          }
        }
        const first = current.cohort.learning_path.modules[0]?.lessons[0];
        return first ? { kind: "lesson", lesson: first } : null;
      });
    }
    setLoaded(true);
  }, [enrollmentId]);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  const lockedIds = useMemo(() => new Set(enrollment?.locked_lesson_ids ?? []), [enrollment]);

  async function onCompleteLesson(lesson: Lesson) {
    if (!enrollment) return;
    try {
      await completeLesson(enrollment.id, lesson.id);
      setToast({ message: t("lessonCompleted"), tone: "success" });
      await refresh();
    } catch {
      setToast({ message: t("error"), tone: "error" });
    }
  }

  async function onSubmitAssignment(assignment: Assignment) {
    if (!enrollment) return;
    const content = draft.trim();
    if (!content) { setDraftError(tv("required")); return; }
    if (content.length < 10) { setDraftError(tv("minLength", { count: 10 })); return; }
    setDraftError(null);
    try {
      await submitAssignment(enrollment.id, assignment.id, content);
      setDraft("");
      setToast({ message: t("submitted"), tone: "success" });
      await refresh();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (fields.content) setDraftError(tv("minLength", { count: 10 }));
      else setToast({ message: t("error"), tone: "error" });
    }
  }

  if (!loaded) return <CourseWorkspaceShell backLabel={t("backToHub")} />;

  const modules = enrollment?.cohort.learning_path.modules ?? [];
  const selectedAssignment = selected?.kind === "assignment" ? selected.assignment : null;
  const attempts = selectedAssignment
    ? (enrollment?.submissions ?? []).filter((item) => item.assignment_id === selectedAssignment.id)
    : [];
  const latest = attempts[0];
  const latestReview = latest?.reviews?.[latest.reviews.length - 1];
  const assignmentModule = selected?.kind === "assignment" ? modules.find((m) => m.id === selected.moduleId) : null;
  const assignmentLocked = assignmentModule
    ? assignmentModule.lessons.some((lesson) => !enrollment?.completed_lesson_ids.includes(lesson.id))
    : false;

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <Link href="/learning" className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy">
        <ArrowLeftIcon className="h-4 w-4" />
        {t("backToHub")}
      </Link>
      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={() => setToast(null)} />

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
              <div className="min-w-0 flex-1 sm:min-w-48">
                <div className="h-2.5 overflow-hidden rounded-full bg-mist">
                  <div className="h-full rounded-full bg-navy" style={{ width: `${enrollment.progress.percent}%` }} />
                </div>
                <p className="mt-1 text-xs text-ink/60">
                  {enrollment.progress.percent}% · {t("lessonsCompletedOf", { done: enrollment.progress.lessons_completed, total: enrollment.progress.lessons_total })}
                  {" · "}{t("assignments")} {enrollment.progress.assignments_approved}/{enrollment.progress.assignments_total}
                  {!enrollment.progress.completed ? ` · ${t("keepGoing")}` : ""}
                </p>
              </div>
              <p className="rounded-2xl bg-mist px-4 py-2.5 text-sm font-medium text-ink">
                {enrollment.progress.completed
                  ? t("pathCompleted")
                  : `${t("nextMissing")}: ${enrollment.progress.next_missing?.module_title} — ${enrollment.progress.next_missing?.title}`}
              </p>
            </div>
          </section>

          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[340px_1fr]">
            {/* Curriculum sidebar: modules in order, assignments inside their module. */}
            <aside className="scroll-area max-h-[80vh] overflow-y-auto rounded-[1.75rem] bg-white p-4" aria-label={t("curriculum")}>
              <h2 className="px-2 text-sm font-bold uppercase tracking-wide text-ink/50">{t("curriculum")}</h2>
              {modules.map((module, moduleIndex) => (
                <div key={module.id} className="mt-4">
                  <h3 className="px-2 text-sm font-bold text-navy">
                    {String(moduleIndex + 1).padStart(2, "0")} · {module.title}
                  </h3>
                  <div className="mt-1.5 space-y-1">
                    {module.lessons.map((lesson) => {
                      const done = enrollment.completed_lesson_ids.includes(lesson.id);
                      const locked = lockedIds.has(lesson.id);
                      const active = selected?.kind === "lesson" && selected.lesson.id === lesson.id;
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          disabled={locked}
                          title={locked ? t("lockedLesson") : undefined}
                          aria-current={active ? "true" : undefined}
                          onClick={() => { setSelected({ kind: "lesson", lesson }); setDraftError(null); }}
                          className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm ${
                            locked
                              ? "cursor-not-allowed text-ink/40"
                              : `cursor-pointer hover:bg-mist ${active ? "bg-mist font-semibold text-navy" : "text-ink/80"}`
                          }`}
                        >
                          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${done ? "bg-teal-brand text-white" : locked ? "bg-mist text-ink/40" : "bg-navy/10 text-navy"}`}>
                            {done ? <CheckIcon className="h-3.5 w-3.5" /> : locked ? <LockIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3 w-3" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{lesson.title}</span>
                            {locked ? <span className="block text-xs">{t("lockedLesson")}</span> : null}
                            {!done && !locked ? <span className="block text-xs font-medium text-teal-brand">{t("currentLesson")}</span> : null}
                          </span>
                        </button>
                      );
                    })}
                    {module.assignments.map((assignment) => {
                      const latestForAssignment = enrollment.submissions.find((item) => item.assignment_id === assignment.id);
                      const active = selected?.kind === "assignment" && selected.assignment.id === assignment.id;
                      return (
                        <button
                          key={assignment.id}
                          type="button"
                          aria-current={active ? "true" : undefined}
                          onClick={() => { setSelected({ kind: "assignment", assignment, moduleId: module.id }); setDraft(""); setDraftError(null); }}
                          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm hover:bg-mist ${active ? "bg-mist font-semibold text-navy" : "text-ink/80"}`}
                        >
                          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${latestForAssignment?.status === "approved" ? "bg-teal-brand text-white" : "bg-amber-brand/20 text-amber-700"}`}>
                            {latestForAssignment?.status === "approved" ? <CheckIcon className="h-3.5 w-3.5" /> : <FileIcon className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{assignment.title}</span>
                            <span className="block text-xs text-ink/50">
                              {latestForAssignment ? t(`status.${latestForAssignment.status}`) : t("status.notSubmitted")}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </aside>

            {/* Content pane: selected lesson or assignment only. */}
            <section className="rounded-[1.75rem] bg-white p-6 sm:p-8">
              {selected?.kind === "lesson" ? (
                <>
                  <h2 className="text-2xl font-bold text-ink">{selected.lesson.title}</h2>
                  <p className="mt-3 leading-7 text-ink/75">{selected.lesson.content}</p>
                  {enrollment.completed_lesson_ids.includes(selected.lesson.id) ? (
                    <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-teal-brand/10 px-4 py-2 text-sm font-semibold text-teal-brand">
                      <CheckIcon className="h-4 w-4" /> {t("completedBadge")}
                    </p>
                  ) : (
                    <button type="button" onClick={() => onCompleteLesson(selected.lesson)} className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                      <CheckIcon className="h-4 w-4" />
                      {t("completeLesson")}
                    </button>
                  )}
                </>
              ) : null}

              {selectedAssignment ? (
                <>
                  <h2 className="text-2xl font-bold text-ink">{selectedAssignment.title}</h2>
                  <p className="mt-2 text-sm text-ink/60">{assignmentModule?.title}</p>
                  <p className="mt-3 leading-7 text-ink/75">{selectedAssignment.instructions}</p>

                  {latest ? (
                    <div className="mt-5 rounded-3xl bg-mist p-5">
                      <p className="text-sm font-semibold text-navy">
                        {t("latestSubmission")} · {t("attempt", { version: latest.version })} · {t(`status.${latest.status}`)}
                      </p>
                      {latest.status === "revision_requested" ? (
                        <p className="mt-2 text-sm font-medium text-amber-800">{t("revisionRequestedNote")}</p>
                      ) : null}
                      {latestReview?.feedback ? (
                        <p className="mt-2 text-sm text-ink/75">{t("instructorFeedback")}: {latestReview.feedback}</p>
                      ) : null}
                      {attempts.length > 1 ? (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm font-semibold text-navy">{t("attemptHistory")}</summary>
                          <ul className="mt-2 space-y-2">
                            {attempts.map((attempt) => (
                              <li key={attempt.id} className="rounded-2xl bg-white p-3 text-sm text-ink/75">
                                <span className="font-semibold text-ink">{t("attempt", { version: attempt.version })}</span>
                                {" · "}{t(`status.${attempt.status}`)}
                                <span className="mt-1 block">{attempt.content}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </div>
                  ) : null}

                  {assignmentLocked ? (
                    <p className="mt-5 flex items-center gap-2 rounded-2xl bg-mist px-4 py-3 text-sm font-medium text-ink/70">
                      <LockIcon className="h-4 w-4 shrink-0" /> {t("assignmentLocked")}
                    </p>
                  ) : latest?.status === "approved" ? null : (
                    <div className="mt-5">
                      <label htmlFor="submission-content" className="text-sm font-semibold text-ink">
                        {latest ? t("resubmit") : t("submitAssignment")}
                      </label>
                      <textarea
                        id="submission-content"
                        value={draft}
                        onChange={(event) => { setDraft(event.target.value); if (draftError) setDraftError(null); }}
                        placeholder={t("submissionPlaceholder")}
                        rows={5}
                        aria-invalid={Boolean(draftError)}
                        aria-describedby="submission-content-error"
                        className={`mt-2 w-full rounded-2xl bg-mist p-3 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 ${draftError ? inputErrorRing : ""}`}
                      />
                      <FieldError id="submission-content-error" message={draftError} />
                      <button type="button" onClick={() => onSubmitAssignment(selectedAssignment)} className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                        <SendIcon className="h-4 w-4" />
                        {latest ? t("resubmit") : t("submitAssignment")}
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </section>
          </div>
        </>
      ) : null}
    </main>
  );
}
