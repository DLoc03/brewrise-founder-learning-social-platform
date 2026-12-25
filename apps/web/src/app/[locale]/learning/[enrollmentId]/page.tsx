"use client";

import { CourseWorkspaceShell } from "@/components/skeletons";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { SOURCE_TARGETS, useNavigationSource } from "@/lib/navigation-context";
import { ArrowLeftIcon, ArrowRightIcon, BookmarkIcon, BuildingIcon, CheckIcon, ClockIcon, FileIcon, FlagIcon, GraduationIcon, LockIcon, MessageIcon, PlayIcon, SendIcon, UsersIcon } from "@/components/icons";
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
  const source = useNavigationSource();
  const backTarget = source ? SOURCE_TARGETS[source] : { href: "/learning", labelKey: "backToHub" };
  const tv = useTranslations("validation");
  const params = useParams<{ enrollmentId: string }>();
  const enrollmentId = Number(params.enrollmentId);
  const cached = readPageCache<{ user: CurrentUser | null; enrollment: Enrollment | null }>(`learning-course-${enrollmentId}`);
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(cached?.enrollment ?? null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [resubmitOpen, setResubmitOpen] = useState(false);
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const [loaded, setLoaded] = useState(Boolean(cached));
  const [sidebarTab, setSidebarTab] = useState<"path" | "learners" | "discuss">("path");
  const [bookmark, setBookmark] = useState<{ lessonId: number; note: string } | null>(null);
  const lessonButtonRefs = useRef(new Map<number, HTMLButtonElement>());
  const bookmarkKey = `brewrise-bookmark-${enrollmentId}`;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(bookmarkKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { lessonId?: unknown; note?: unknown };
        if (typeof parsed.lessonId === "number") {
          setBookmark({ lessonId: parsed.lessonId, note: typeof parsed.note === "string" ? parsed.note : "" });
        }
      }
    } catch { /* corrupted bookmark is ignored */ }
  }, [bookmarkKey]);

  function saveBookmark(next: { lessonId: number; note: string } | null) {
    setBookmark(next);
    try {
      if (next) window.localStorage.setItem(bookmarkKey, JSON.stringify(next));
      else window.localStorage.removeItem(bookmarkKey);
    } catch { /* storage unavailable; bookmark still works for this visit */ }
  }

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
      setToast({ title: t("toastLessonCompletedTitle"), message: t("lessonCompleted"), tone: "success" });
      await refresh();
    } catch {
      setToast({ title: t("toastLessonCompleteFailedTitle"), message: t("toastLessonCompleteFailedMessage"), tone: "error" });
    }
  }

  async function onSubmitAssignment(assignment: Assignment) {
    if (!enrollment) return;
    const content = draft.trim();
    const isResubmit = (enrollment.submissions ?? []).some((item) => item.assignment_id === assignment.id);
    if (!content || content.length < 10) {
      const message = content ? tv("submissionContentMinLength") : tv("enterSubmissionContent");
      setDraftError(message);
      setToast({ title: t("toastSubmissionFixTitle"), message, tone: "warning" });
      return;
    }
    setDraftError(null);
    try {
      await submitAssignment(enrollment.id, assignment.id, content);
      setDraft("");
      setResubmitOpen(false);
      setToast(isResubmit
        ? { title: t("toastResubmittedTitle"), message: t("toastResubmittedMessage"), tone: "success" }
        : { title: t("toastSubmittedTitle"), message: t("submitted"), tone: "success" });
      await refresh();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (fields.content) {
        const message = tv("submissionContentMinLength");
        setDraftError(message);
        setToast({ title: t("toastSubmissionFixTitle"), message, tone: "warning" });
      } else {
        setToast({ title: t("toastSubmissionFailedTitle"), message: t("toastSubmissionFailedMessage"), tone: "error" });
      }
    }
  }

  if (!loaded) return <CourseWorkspaceShell backLabel={t(backTarget.labelKey)} />;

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

  // Curriculum order mirrors the sidebar: each module's lessons, then its
  // assignments. The next step after a completed lesson is the first later
  // item that is unlocked and still needs work (incomplete lesson, or an
  // assignment not yet approved); if everything later is already done, fall
  // back to the first later unlocked item for review.
  const curriculum: Selection[] = modules.flatMap((module) => [
    ...module.lessons.map((lesson): Selection => ({ kind: "lesson", lesson })),
    ...module.assignments.map((assignment): Selection => ({ kind: "assignment", assignment, moduleId: module.id })),
  ]);
  const itemUnlocked = (item: Selection) => item.kind === "lesson"
    ? !lockedIds.has(item.lesson.id)
    : !(modules.find((m) => m.id === item.moduleId)?.lessons.some(
        (lesson) => !enrollment?.completed_lesson_ids.includes(lesson.id)) ?? false);
  const itemNeedsWork = (item: Selection) => item.kind === "lesson"
    ? !enrollment?.completed_lesson_ids.includes(item.lesson.id)
    : enrollment?.submissions.find((sub) => sub.assignment_id === item.assignment.id)?.status !== "approved";
  const selectedIndex = selected
    ? curriculum.findIndex((item) => item.kind === selected.kind
        && (item.kind === "lesson" && selected.kind === "lesson"
          ? item.lesson.id === selected.lesson.id
          : item.kind === "assignment" && selected.kind === "assignment"
            ? item.assignment.id === selected.assignment.id
            : false))
    : -1;
  const laterItems = selectedIndex >= 0 ? curriculum.slice(selectedIndex + 1) : [];
  const nextItem = laterItems.find((item) => itemUnlocked(item) && itemNeedsWork(item))
    ?? laterItems.find((item) => itemUnlocked(item))
    ?? null;
  const allContentDone = Boolean(enrollment) && curriculum.every((item) => !itemNeedsWork(item));
  const bookmarkedLesson = bookmark
    ? modules.flatMap((module) => module.lessons).find((lesson) => lesson.id === bookmark.lessonId) ?? null
    : null;
  function goToBookmark() {
    if (!bookmarkedLesson) return;
    setSidebarTab("path");
    setSelected({ kind: "lesson", lesson: bookmarkedLesson });
    setDraftError(null);
    setResubmitOpen(false);
    requestAnimationFrame(() => {
      lessonButtonRefs.current.get(bookmarkedLesson.id)?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }
  function goToNext() {
    if (!nextItem) return;
    setSelected(nextItem);
    setDraft("");
    setDraftError(null);
    setResubmitOpen(false);
  }

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <Link href={backTarget.href} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy">
        <ArrowLeftIcon className="h-4 w-4" />
        {t(backTarget.labelKey)}
      </Link>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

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
              <div className="flex gap-1.5" role="tablist" aria-label={t("curriculum")}>
                {([
                  { key: "path" as const, label: t("tabPath"), icon: <PlayIcon className="h-3.5 w-3.5" /> },
                  { key: "learners" as const, label: t("tabLearners"), icon: <UsersIcon className="h-4 w-4" /> },
                  { key: "discuss" as const, label: t("tabDiscuss"), icon: <MessageIcon className="h-4 w-4" /> },
                ]).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={sidebarTab === item.key}
                    onClick={() => setSidebarTab(item.key)}
                    className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold ${
                      sidebarTab === item.key ? "bg-navy text-white" : "bg-mist text-navy hover:bg-navy/10"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
              {sidebarTab === "learners" ? (
                <div className="mt-4">
                  <p className="px-2 text-xs font-semibold uppercase tracking-wide text-ink/50">
                    {t("cohortLearnersCount", { count: (enrollment.cohort_learners ?? []).length })}
                  </p>
                  {(enrollment.cohort_learners ?? []).length === 0 ? (
                    <p className="mt-3 rounded-2xl bg-mist px-4 py-5 text-center text-sm text-ink/65">{t("cohortLearnersEmpty")}</p>
                  ) : (
                    <ul className="mt-2 space-y-1">
                      {(enrollment.cohort_learners ?? []).map((learner) => (
                        <li key={learner.id} className="flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-sm text-ink/85">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy/10 text-xs font-bold text-navy">
                            {learner.name.trim().charAt(0).toUpperCase()}
                          </span>
                          <span className="min-w-0 truncate font-medium">{learner.name}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : sidebarTab === "discuss" ? (
                <div className="mt-4 rounded-3xl bg-mist p-5 text-center">
                  <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-navy text-white">
                    <MessageIcon className="h-5 w-5" />
                  </span>
                  <p className="mt-3 font-bold text-ink">{t("discussComingTitle")}</p>
                  <p className="mt-1 text-sm leading-6 text-ink/65">{t("discussComingMessage")}</p>
                </div>
              ) : (
                <>
                  <h2 className="mt-4 px-2 text-sm font-bold uppercase tracking-wide text-ink/50">{t("curriculum")}</h2>
                  {bookmarkedLesson ? (
                    <div className="mt-3 rounded-2xl bg-amber-brand/15 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
                        <BookmarkIcon className="h-3.5 w-3.5" /> {t("bookmarkedLesson")}
                      </p>
                      <p className="mt-1 truncate text-sm font-semibold text-ink">{bookmarkedLesson.title}</p>
                      {bookmark?.note ? <p className="mt-0.5 text-xs leading-5 text-ink/65">{bookmark.note}</p> : null}
                      <button
                        type="button"
                        onClick={goToBookmark}
                        className="mt-2 cursor-pointer rounded-full bg-navy px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        {t("goToBookmark")}
                      </button>
                    </div>
                  ) : null}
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
                          ref={(node) => {
                            if (node) lessonButtonRefs.current.set(lesson.id, node);
                            else lessonButtonRefs.current.delete(lesson.id);
                          }}
                          type="button"
                          disabled={locked}
                          title={locked ? t("lockedLesson") : undefined}
                          aria-current={active ? "true" : undefined}
                          onClick={() => { setSelected({ kind: "lesson", lesson }); setDraftError(null); setResubmitOpen(false); }}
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
                            {bookmark?.lessonId === lesson.id ? (
                              <span className="flex items-center gap-1 text-xs font-medium text-amber-800">
                                <BookmarkIcon className="h-3 w-3" /> {t("bookmarkedLesson")}
                              </span>
                            ) : null}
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
                          onClick={() => { setSelected({ kind: "assignment", assignment, moduleId: module.id }); setDraft(""); setDraftError(null); setResubmitOpen(false); }}
                          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm hover:bg-mist ${active ? "bg-mist font-semibold text-navy" : "text-ink/80"}`}
                        >
                          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${latestForAssignment?.status === "approved" ? "bg-teal-brand text-white" : "bg-amber-brand/20 text-amber-700"}`}>
                            {latestForAssignment?.status === "approved" ? <CheckIcon className="h-3.5 w-3.5" /> : <FileIcon className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{assignment.title}</span>
                            <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              latestForAssignment?.status === "approved"
                                ? "bg-teal-brand/10 text-teal-brand"
                                : latestForAssignment?.status === "revision_requested"
                                  ? "bg-amber-brand/25 text-amber-800"
                                  : latestForAssignment?.status === "submitted"
                                    ? "bg-navy/10 text-navy"
                                    : "bg-mist text-ink/50"
                            }`}>
                              {latestForAssignment ? t(`status.${latestForAssignment.status}`) : t("status.notSubmitted")}
                            </span>
                            <span className="ml-1.5 mt-0.5 inline-block rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-ink/55">
                              {assignment.required ? t("requiredBadge") : t("optionalBadge")}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
                </>
              )}
            </aside>

            {/* Content pane: selected lesson or assignment only. */}
            <section className="rounded-[1.75rem] bg-white p-6 sm:p-8">
              {selected?.kind === "lesson" ? (
                <>
                  <h2 className="text-2xl font-bold text-ink">{selected.lesson.title}</h2>
                  <div className="mt-3 rounded-3xl bg-mist p-4">
                    {bookmark?.lessonId === selected.lesson.id ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-brand/20 px-3 py-1.5 text-sm font-semibold text-amber-800">
                            <BookmarkIcon className="h-4 w-4" /> {t("bookmarkedLesson")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              saveBookmark(null);
                              setToast({ title: t("bookmarkRemovedTitle"), message: t("bookmarkRemovedMessage"), tone: "info" });
                            }}
                            className="cursor-pointer rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-navy"
                          >
                            {t("removeBookmark")}
                          </button>
                        </div>
                        <label htmlFor="bookmark-note" className="mt-3 block text-sm font-semibold text-ink">
                          {t("bookmarkNoteLabel")}
                        </label>
                        <input
                          id="bookmark-note"
                          value={bookmark.note}
                          onChange={(event) => saveBookmark({ lessonId: selected.lesson.id, note: event.target.value })}
                          placeholder={t("bookmarkNotePlaceholder")}
                          className="mt-2 w-full rounded-2xl bg-white px-3 py-2.5 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
                        />
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          saveBookmark({ lessonId: selected.lesson.id, note: "" });
                          setToast({ title: t("bookmarkSavedTitle"), message: t("bookmarkSavedMessage"), tone: "success" });
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                      >
                        <BookmarkIcon className="h-4 w-4" /> {t("bookmarkLesson")}
                      </button>
                    )}
                  </div>
                  <p className="mt-3 leading-7 text-ink/75">{selected.lesson.content}</p>
                  {enrollment.completed_lesson_ids.includes(selected.lesson.id) ? (
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <p className="inline-flex items-center gap-2 rounded-full bg-teal-brand/10 px-4 py-2 text-sm font-semibold text-teal-brand">
                        <CheckIcon className="h-4 w-4" /> {t("completedBadge")}
                      </p>
                      {nextItem ? (
                        <button type="button" onClick={goToNext} className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                          {nextItem.kind === "assignment" ? t("nextAssignment") : t("nextLesson")}
                          <ArrowRightIcon className="h-4 w-4" />
                        </button>
                      ) : allContentDone ? (
                        <p className="flex items-start gap-2.5 rounded-3xl bg-teal-brand/10 px-5 py-4 text-sm text-ink">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-brand text-white"><CheckIcon className="h-4 w-4" /></span>
                          <span>
                            <span className="block font-bold text-teal-brand">{t("courseContentCompletedTitle")}</span>
                            <span className="mt-0.5 block leading-6 text-ink/75">{t("courseContentCompletedMessage")}</span>
                          </span>
                        </p>
                      ) : null}
                    </div>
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
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${selectedAssignment.required ? "bg-navy/10 text-navy" : "bg-mist text-ink/55"}`}>
                      {selectedAssignment.required ? t("requiredBadge") : t("optionalBadge")}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-xs font-semibold text-ink/70">
                      <ClockIcon className="h-3.5 w-3.5" />
                      {selectedAssignment.applied_due_at || selectedAssignment.due_at
                        ? t("appliedDeadline", { date: new Date(selectedAssignment.applied_due_at ?? selectedAssignment.due_at ?? "").toLocaleString() })
                        : `${t("deadlineLabel")}: ${t("noDeadline")}`}
                    </span>
                    <span className="rounded-full bg-mist px-2.5 py-1 text-xs font-semibold text-ink/70">
                      {t("latePolicyLabel")}: {selectedAssignment.late_policy === "lock_after_due" ? t("latePolicyBlock") : t("latePolicyAllow")}
                    </span>
                    <span className="rounded-full bg-mist px-2.5 py-1 text-xs font-semibold text-ink/70">
                      {selectedAssignment.max_attempts === null || selectedAssignment.max_attempts === undefined
                        ? t("unlimitedAttempts")
                        : `${t("attemptsUsedOf", { used: selectedAssignment.attempts_used ?? attempts.length, max: selectedAssignment.max_attempts })} · ${t("attemptsLeft", { count: selectedAssignment.attempts_left ?? Math.max(0, selectedAssignment.max_attempts - attempts.length) })}`}
                    </span>
                  </div>
                  <p className="mt-3 leading-7 text-ink/75">{selectedAssignment.instructions}</p>

                  {latest ? (
                    <div className="mt-5 rounded-3xl bg-mist p-5">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-navy">
                        {t("latestSubmission")} · {t("attempt", { version: latest.version })}
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          latest.status === "approved"
                            ? "bg-teal-brand/10 text-teal-brand"
                            : latest.status === "revision_requested"
                              ? "bg-amber-brand/25 text-amber-800"
                              : "bg-navy/10 text-navy"
                        }`}>
                          {t(`status.${latest.status}`)}
                        </span>
                        {latest.is_late ? (
                          <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700">{t("lateBadge")}</span>
                        ) : null}
                      </p>
                      {latest.is_late ? <p className="mt-1 text-sm font-medium text-red-700">{t("lateSubmissionNote")}</p> : null}
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink/80">{latest.content}</p>
                      {attempts.length > 1 ? (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm font-semibold text-navy">{t("attemptHistory")}</summary>
                          <ul className="mt-2 space-y-2">
                            {attempts.map((attempt) => (
                              <li key={attempt.id} className="rounded-2xl bg-white p-3 text-sm text-ink/75">
                                <span className="font-semibold text-ink">{t("attempt", { version: attempt.version })}</span>
                                {" · "}{t(`status.${attempt.status}`)}
                                {attempt.is_late ? (
                                  <span className="ml-1.5 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">{t("lateBadge")}</span>
                                ) : null}
                                <span className="mt-1 block whitespace-pre-wrap">{attempt.content}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Waiting-for-grading copy shows only while pending:
                      approved and revision-requested show their own
                      status/feedback card below, never this message. */}
                  {latest?.status === "submitted" ? (
                    <div className="mt-4 flex items-start gap-3 rounded-3xl bg-navy/5 p-5" role="status" aria-label={t("waitingForGradingTitle")}>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy text-white">
                        <ClockIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide text-navy">{t("status.submitted")}</p>
                        <p className="mt-0.5 font-bold text-ink">{t("waitingForGradingTitle")}</p>
                        <p className="mt-1 text-sm leading-6 text-ink/75">{t("waitingForGradingMessage")}</p>
                      </div>
                    </div>
                  ) : null}

                  {latest && (latestReview?.feedback || latest.status === "revision_requested" || latest.status === "approved") ? (
                    <div className={`mt-4 flex items-start gap-3 rounded-3xl p-5 ${
                      latest.status === "revision_requested"
                        ? "bg-amber-brand/15"
                        : latest.status === "approved"
                          ? "bg-teal-brand/10"
                          : "bg-navy/5"
                    }`} role="note" aria-label={t("instructorFeedback")}>
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-white ${
                        latest.status === "revision_requested" ? "bg-amber-brand" : latest.status === "approved" ? "bg-teal-brand" : "bg-navy"
                      }`}>
                        {latest.status === "revision_requested"
                          ? <FlagIcon className="h-5 w-5" />
                          : latest.status === "approved"
                            ? <CheckIcon className="h-5 w-5" />
                            : <GraduationIcon className="h-5 w-5" />}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-xs font-bold uppercase tracking-wide ${
                          latest.status === "revision_requested" ? "text-amber-800" : latest.status === "approved" ? "text-teal-brand" : "text-navy"
                        }`}>
                          {t("instructorFeedback")}
                        </p>
                        <p className="mt-0.5 font-bold text-ink">
                          {latest.status === "revision_requested"
                            ? t("feedbackRevisionTitle")
                            : latest.status === "approved"
                              ? t("feedbackApprovedTitle")
                              : t(`status.${latest.status}`)}
                        </p>
                        {latest.status === "revision_requested" ? (
                          <p className="mt-1 text-sm font-medium text-amber-900">{t("revisionRequestedNote")}</p>
                        ) : null}
                        {latestReview?.feedback ? (
                          <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-7 text-ink">{latestReview.feedback}</p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {selectedAssignment.attempts_left === 0 && latest?.status !== "approved" ? (
                    <p className="mt-5 flex items-center gap-2 rounded-2xl bg-amber-brand/15 px-4 py-3 text-sm font-medium text-amber-900">
                      <ClockIcon className="h-4 w-4 shrink-0" /> {t("attemptsExhausted")}
                    </p>
                  ) : assignmentLocked ? (
                    <p className="mt-5 flex items-center gap-2 rounded-2xl bg-mist px-4 py-3 text-sm font-medium text-ink/70">
                      <LockIcon className="h-4 w-4 shrink-0" /> {t("assignmentLocked")}
                    </p>
                  ) : latest?.status === "approved" ? (
                    <p className="mt-5 flex items-center gap-2 rounded-2xl bg-teal-brand/10 px-4 py-3 text-sm font-semibold text-teal-brand">
                      <CheckIcon className="h-4 w-4 shrink-0" /> {t("approvedSubmissionNote")}
                    </p>
                  ) : latest && !resubmitOpen ? (
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <p className="min-w-0 flex-1 text-sm leading-6 text-ink/70">
                        {latest.status === "revision_requested"
                          ? t("revisionRequestedNote")
                          : latest.status === "submitted"
                            ? t("submittedWaitingNote")
                            : ""}
                      </p>
                      <button
                        type="button"
                        onClick={() => setResubmitOpen(true)}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold ${
                          latest.status === "revision_requested" ? "bg-navy text-white" : "bg-mist text-navy hover:bg-navy/10"
                        }`}
                      >
                        <SendIcon className="h-4 w-4" />
                        {t("resubmitButton")}
                      </button>
                    </div>
                  ) : (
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
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => onSubmitAssignment(selectedAssignment)} className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                          <SendIcon className="h-4 w-4" />
                          {latest ? t("resubmitButton") : t("submitAssignment")}
                        </button>
                        {latest ? (
                          <button
                            type="button"
                            onClick={() => { setResubmitOpen(false); setDraftError(null); }}
                            className="cursor-pointer rounded-full bg-mist px-5 py-2.5 text-sm font-semibold text-navy hover:bg-navy/10"
                          >
                            {t("cancel")}
                          </button>
                        ) : null}
                      </div>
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
