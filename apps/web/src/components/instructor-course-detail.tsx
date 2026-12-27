"use client";

/**
 * Bước 3: one course, one URL. Chapter/lesson/assignment tree in
 * sort_order; drag-drop (grip) and ⋯ Move up/down (keyboard) both
 * send the complete ordered id list for their scope and renumber
 * server-side. Organization admins read the tree view-only.
 */
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useState, type DragEvent, type ReactNode } from "react";
import { ApiError } from "@/lib/api-error";
import { formatInstructorDateTime } from "@/lib/instructor-datetime";
import {
  assignmentDeadlineSummary,
  moveIdBy,
  movedIds,
  pendingReviews,
  submittedLearners,
  totalLearners,
} from "@/lib/instructor-assignment-row";
import {
  fetchInstructorCourse,
  reorderModuleAssignments,
  reorderModuleLessons,
  reorderPathModules,
  type InstructorAssignment,
  type InstructorCourse,
} from "@/lib/learning";
import { Toast } from "./feedback";
import { BookIcon, ClockIcon, FileIcon, GripIcon, UsersIcon } from "./icons";
import { AssignmentStatusBadge, instructorCard } from "./instructor-assignments";
import { InstructorMenu } from "./instructor-menu";
import { btnOutline, btnPrimary } from "./ui";

type ToastState = { title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null;
type Module = NonNullable<InstructorCourse["modules"]>[number];
type DragKind = "chapter" | "lesson" | "assignment";

const bySort = <T extends { sort_order: number; id: number }>(items: T[]): T[] =>
  [...items].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

export function InstructorCourseDetail({ courseId }: { courseId: number }) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const [course, setCourse] = useState<InstructorCourse | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [classesCount, setClassesCount] = useState(0);
  const [canManage, setCanManage] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "notFound" | "error">("loading");
  const [toast, setToast] = useState<ToastState>(null);
  const [reordering, setReordering] = useState(false);
  const [dragItem, setDragItem] = useState<{ kind: DragKind; scopeId: number; id: number } | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const data = await fetchInstructorCourse(courseId);
      setCourse(data.course);
      setModules(
        bySort(data.course.modules ?? []).map((module) => ({
          ...module,
          lessons: bySort(module.lessons ?? []),
          assignments: bySort(module.assignments ?? []),
        })),
      );
      setClassesCount(data.classes?.length ?? data.course.counts?.classes ?? data.course.classes_count ?? 0);
      setCanManage(data.can_manage ?? false);
      setLoadState("ready");
    } catch (error) {
      setLoadState(error instanceof ApiError && error.status === 404 ? "notFound" : "error");
    }
  }, [courseId]);

  useEffect(() => {
    load();
  }, [load]);

  async function applyOrder(
    optimistic: (current: Module[]) => Module[],
    persist: () => Promise<unknown>,
    savedMessage: string,
  ) {
    if (reordering) return;
    const snapshot = modules;
    setModules(optimistic);
    setReordering(true);
    try {
      await persist();
      setToast({ title: t("toastReorderSavedTitle"), message: savedMessage, tone: "success" });
    } catch {
      setModules(snapshot);
      setToast({ title: t("toastReorderFailedTitle"), message: t("toastReorderFailedMessage"), tone: "error" });
    } finally {
      setReordering(false);
    }
  }

  function chapterOrder(orderedIds: number[]) {
    if (orderedIds.join() === modules.map((module) => module.id).join()) return;
    applyOrder(
      (current) =>
        bySort(current.map((module) => ({ ...module, sort_order: orderedIds.indexOf(module.id) + 1 }))),
      () => reorderPathModules(courseId, orderedIds),
      t("toastChapterReorderSavedMessage"),
    );
  }

  function lessonOrder(moduleId: number, orderedIds: number[]) {
    const module = modules.find((item) => item.id === moduleId);
    if (!module || orderedIds.join() === module.lessons.map((lesson) => lesson.id).join()) return;
    applyOrder(
      (current) =>
        current.map((item) =>
          item.id === moduleId
            ? { ...item, lessons: bySort(item.lessons.map((lesson) => ({ ...lesson, sort_order: orderedIds.indexOf(lesson.id) + 1 }))) }
            : item,
        ),
      () => reorderModuleLessons(moduleId, orderedIds),
      t("toastLessonReorderSavedMessage"),
    );
  }

  function assignmentOrder(moduleId: number, orderedIds: number[]) {
    const module = modules.find((item) => item.id === moduleId);
    if (!module || orderedIds.join() === module.assignments.map((assignment) => assignment.id).join()) return;
    applyOrder(
      (current) =>
        current.map((item) =>
          item.id === moduleId
            ? {
                ...item,
                assignments: bySort(
                  item.assignments.map((assignment) => ({ ...assignment, sort_order: orderedIds.indexOf(assignment.id) + 1 })),
                ),
              }
            : item,
        ),
      () => reorderModuleAssignments(moduleId, orderedIds),
      t("toastReorderSavedMessage"),
    );
  }

  function grip(kind: DragKind, scopeId: number, id: number, title: string) {
    if (!canManage) return null;
    return (
      <span
        draggable={!reordering}
        title={`${t("dragToReorder")}: ${title}`}
        aria-hidden="true"
        onDragStart={(event) => {
          setDragItem({ kind, scopeId, id });
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", String(id));
        }}
        onDragEnd={() => {
          setDragItem(null);
          setDragOverId(null);
        }}
        className="inline-flex h-10 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-ink/40 hover:bg-navy/5 hover:text-navy active:cursor-grabbing"
      >
        <GripIcon className="h-5 w-5" />
      </span>
    );
  }

  function dropProps(kind: DragKind, scopeId: number, targetIndex: number, ids: number[], onMove: (orderedIds: number[]) => void) {
    if (!canManage) return {};
    return {
      onDragOver: (event: DragEvent) => {
        if (dragItem?.kind === kind && dragItem.scopeId === scopeId) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setDragOverId(ids[targetIndex]);
        }
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        setDragOverId(null);
        if (dragItem?.kind === kind && dragItem.scopeId === scopeId && dragItem.id !== ids[targetIndex]) {
          onMove(movedIds(ids, dragItem.id, targetIndex));
        }
        setDragItem(null);
      },
    };
  }

  function moveMenu(
    title: string,
    ids: number[],
    id: number,
    onMove: (orderedIds: number[]) => void,
  ): ReactNode {
    if (!canManage) return null;
    const index = ids.indexOf(id);
    return (
      <InstructorMenu
        label={`${t("detailMoreActions")}: ${title}`}
        items={[
          {
            label: t("moveUp"),
            disabled: reordering || index <= 0,
            onClick: () => onMove(moveIdBy(ids, id, -1)),
          },
          {
            label: t("moveDown"),
            disabled: reordering || index < 0 || index >= ids.length - 1,
            onClick: () => onMove(moveIdBy(ids, id, 1)),
          },
        ]}
      />
    );
  }

  function assignmentMeta(assignment: InstructorAssignment) {
    const deadline = assignmentDeadlineSummary(assignment);
    const pending = pendingReviews(assignment);
    return (
      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink/60">
        <span className="inline-flex items-center gap-1">
          <ClockIcon className="h-4 w-4 shrink-0" />
          {deadline.date
            ? `${deadline.className ? `${deadline.className}: ` : ""}${formatInstructorDateTime(deadline.date, locale)}${deadline.otherClasses > 0 ? ` · ${t("assignmentDeadlineMoreClasses", { count: deadline.otherClasses })}` : ""}`
            : t("noDeadline")}
        </span>
        <span className="inline-flex items-center gap-1">
          <UsersIcon className="h-4 w-4 shrink-0" />
          {t("assignmentSubmittedOf", { submitted: submittedLearners(assignment), total: totalLearners(assignment) })}
        </span>
        {pending > 0 ? (
          <span className="rounded-full bg-navy/10 px-2.5 py-0.5 text-xs font-bold text-navy">
            {t("detailPendingCount", { count: pending })}
          </span>
        ) : null}
      </span>
    );
  }

  if (loadState === "loading") {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-5 w-56 animate-pulse rounded-full bg-navy/10" />
        <div className={`${instructorCard} animate-pulse p-5 sm:p-6`}>
          <div className="h-7 w-2/5 rounded-full bg-navy/10" />
          <div className="mt-4 h-4 w-3/5 rounded-full bg-navy/10" />
        </div>
        <div className={`${instructorCard} animate-pulse p-5 sm:p-6`}>
          <div className="h-40 rounded-2xl bg-mist" />
        </div>
      </div>
    );
  }

  if (loadState !== "ready" || !course) {
    return (
      <div className={`${instructorCard} p-6 text-center`}>
        <h2 className="text-lg font-bold text-ink">
          {loadState === "notFound" ? t("courseNotFoundTitle") : t("courseLoadError")}
        </h2>
        {loadState === "notFound" ? <p className="mt-2 text-sm text-ink/65">{t("courseNotFoundMessage")}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {loadState === "error" ? (
            <button type="button" onClick={load} className={btnPrimary}>
              {t("retry")}
            </button>
          ) : null}
          <Link href="/me/instructor?section=courses" className={btnOutline}>
            {t("courseDetailBack")}
          </Link>
        </div>
      </div>
    );
  }

  const counts = course.counts;
  const chapterIds = modules.map((module) => module.id);

  return (
    <section aria-label={course.title}>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <nav aria-label="breadcrumb" className="mt-4 text-sm text-ink/60">
        <Link
          href="/me/instructor?section=courses"
          className="cursor-pointer font-semibold text-navy underline-offset-4 hover:underline"
        >
          {t("workspaceTabCourses")}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{course.title}</span>
      </nav>

      <div className={`${instructorCard} mt-3 p-5 sm:p-6`}>
        <h2 className="text-xl font-bold text-ink">{course.title}</h2>
        {course.summary ? <p className="mt-1 text-sm leading-6 text-ink/65">{course.summary}</p> : null}
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink/60">
          <span>{t("courseChaptersCount", { count: counts?.modules ?? modules.length })}</span>
          <span>{t("courseLessonsCount", { count: counts?.lessons ?? modules.reduce((sum, module) => sum + module.lessons.length, 0) })}</span>
          <span>{t("courseAssignmentsCount", { count: counts?.assignments ?? modules.reduce((sum, module) => sum + module.assignments.length, 0) })}</span>
          <span>{t("courseLearnersCount", { count: counts?.learners ?? course.learners_count ?? 0 })}</span>
        </p>
        <p className="mt-3">
          <Link
            href={`/me/instructor/classes?course=${course.id}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy transition hover:bg-navy/10"
          >
            <UsersIcon className="h-4 w-4" />
            {t("courseTeachingClasses", { count: classesCount })}
          </Link>
        </p>
        {!canManage ? <p className="mt-3 text-sm text-ink/60">{t("workspaceViewOnlyNote")}</p> : null}
        {canManage ? <p className="mt-3 text-sm text-ink/60">{t("courseTreeHint")}</p> : null}
      </div>

      {modules.length === 0 ? (
        <p className={`${instructorCard} mt-4 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
          {t("courseNoChapters")}
        </p>
      ) : (
        modules.map((module, chapterIndex) => {
          const lessonIds = module.lessons.map((lesson) => lesson.id);
          const assignmentIds = module.assignments.map((assignment) => assignment.id);
          return (
            <section
              key={module.id}
              {...dropProps("chapter", course.id, chapterIndex, chapterIds, chapterOrder)}
              aria-label={module.title}
              className={`${instructorCard} mt-4 p-5 sm:p-6 ${dragItem?.kind === "chapter" && dragItem.id === module.id ? "opacity-50" : ""} ${dragOverId === module.id && dragItem?.kind === "chapter" && dragItem.id !== module.id ? "outline-2 outline-dashed outline-navy/50" : ""}`}
            >
              <div className="flex items-center gap-2">
                {grip("chapter", course.id, module.id, module.title)}
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm font-extrabold text-white">
                  {chapterIndex + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-bold text-ink">{module.title}</h3>
                  {module.summary ? <p className="truncate text-sm text-ink/55">{module.summary}</p> : null}
                </div>
                {moveMenu(module.title, chapterIds, module.id, chapterOrder)}
              </div>

              <h4 className="mt-5 text-xs font-bold uppercase tracking-wide text-ink/45">{t("chapterLessons")}</h4>
              {module.lessons.length === 0 ? (
                <p className="mt-2 rounded-2xl bg-mist px-4 py-3 text-sm text-ink/60">{t("chapterEmptyLessons")}</p>
              ) : (
                <ul className="mt-1 divide-y divide-navy/5">
                  {module.lessons.map((lesson, lessonIndex) => (
                    <li
                      key={lesson.id}
                      {...dropProps("lesson", module.id, lessonIndex, lessonIds, (ids) => lessonOrder(module.id, ids))}
                      className={`flex items-center gap-2 rounded-2xl py-2 ${dragItem?.kind === "lesson" && dragItem.id === lesson.id ? "opacity-50" : ""} ${dragOverId === lesson.id && dragItem?.kind === "lesson" && dragItem.id !== lesson.id ? "outline-2 outline-dashed outline-navy/50" : ""}`}
                    >
                      {grip("lesson", module.id, lesson.id, lesson.title)}
                      <BookIcon className="h-4 w-4 shrink-0 text-teal-brand" />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{lesson.title}</span>
                      {moveMenu(lesson.title, lessonIds, lesson.id, (ids) => lessonOrder(module.id, ids))}
                    </li>
                  ))}
                </ul>
              )}

              <h4 className="mt-5 text-xs font-bold uppercase tracking-wide text-ink/45">{t("chapterAssignments")}</h4>
              {module.assignments.length === 0 ? (
                <p className="mt-2 rounded-2xl bg-mist px-4 py-3 text-sm text-ink/60">{t("chapterEmptyAssignments")}</p>
              ) : (
                <ul className="mt-1 divide-y divide-navy/5">
                  {module.assignments.map((assignment, assignmentIndex) => (
                    <li
                      key={assignment.id}
                      {...dropProps("assignment", module.id, assignmentIndex, assignmentIds, (ids) => assignmentOrder(module.id, ids))}
                      className={`flex items-center gap-2 rounded-2xl py-2.5 ${dragItem?.kind === "assignment" && dragItem.id === assignment.id ? "opacity-50" : ""} ${dragOverId === assignment.id && dragItem?.kind === "assignment" && dragItem.id !== assignment.id ? "outline-2 outline-dashed outline-navy/50" : ""}`}
                    >
                      {grip("assignment", module.id, assignment.id, assignment.title)}
                      <FileIcon className="h-4 w-4 shrink-0 text-navy" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/me/instructor/assignments/${assignment.id}?tab=submissions&from=${encodeURIComponent("section=assignments")}`}
                            className="min-w-0 cursor-pointer truncate font-semibold text-ink underline-offset-4 hover:text-navy hover:underline"
                          >
                            {assignment.title}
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
                        {assignmentMeta(assignment)}
                      </div>
                      {moveMenu(assignment.title, assignmentIds, assignment.id, (ids) => assignmentOrder(module.id, ids))}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}
    </section>
  );
}
