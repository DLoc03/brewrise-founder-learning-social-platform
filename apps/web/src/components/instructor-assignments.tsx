"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatInstructorDateTime } from "@/lib/instructor-datetime";
import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { fieldErrorsOf } from "@/lib/api-error";
import {
  FILE_TYPE_WHITELIST,
  SUBMISSION_MODES,
  assignmentFileTypes,
  assignmentMaxFileSizeMb,
  assignmentMaxFiles,
  assignmentModes,
  createInstructorAssignment,
  deleteInstructorAssignment,
  fetchAssignmentLearners,
  fetchInstructorAssignments,
  reorderModuleAssignments,
  reorderModuleLessons,
  reorderPathModules,
  setCohortDeadline,
  transitionInstructorAssignment,
  updateInstructorAssignment,
  type AssignmentInput,
  type AssignmentLearner,
  type InstructorAssignment,
  type InstructorModule,
  type LatePolicy,
  type SubmissionMode,
} from "@/lib/learning";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { ClockIcon, FileIcon, GripIcon, PencilIcon, PlusIcon, SearchIcon, UsersIcon } from "./icons";
import { ConfirmDialog, Select } from "./ui";

const FILE_TYPE_GROUPS: Array<{ labelKey: string; types: string[] }> = [
  { labelKey: "fileGroupDocuments", types: ["pdf", "doc", "docx", "txt", "md"] },
  { labelKey: "fileGroupData", types: ["xls", "xlsx", "ppt", "pptx", "csv"] },
  { labelKey: "fileGroupMedia", types: ["png", "jpg", "jpeg", "webp"] },
  { labelKey: "fileGroupArchive", types: ["zip"] },
];

type ToastState = { title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null;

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

function AssignmentsSkeleton() {
  return (
    <div className="mt-4 space-y-3" aria-busy="true">
      {[0, 1, 2].map((index) => (
        <div key={index} className="animate-pulse rounded-3xl bg-white p-5">
          <div className="h-4 w-2/5 rounded-full bg-navy/10" />
          <div className="mt-3 h-3 w-3/5 rounded-full bg-navy/10" />
          <div className="mt-4 flex gap-2">
            <div className="h-8 w-24 rounded-full bg-navy/10" />
            <div className="h-8 w-24 rounded-full bg-navy/10" />
            <div className="h-8 w-28 rounded-full bg-navy/10" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Submitted / not-submitted learners for one assignment, with search + filters. */
export function AssignmentLearnersPanel({ assignment, detail = false }: { assignment: InstructorAssignment; detail?: boolean }) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const [learners, setLearners] = useState<AssignmentLearner[] | null>(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [cohortId, setCohortId] = useState("");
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
    <div className="mt-4 border-t border-navy/10 pt-4">
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <div className="flex flex-wrap items-center gap-2">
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
          value={state}
          ariaLabel={t("filterStatus")}
          onChange={setState}
          options={[
            { value: "", label: t("learnersAllStates") },
            { value: "submitted", label: t("learnersSubmitted") },
            { value: "not_submitted", label: t("learnersNotSubmitted") },
          ]}
        />
        <Select
          value={cohortId}
          ariaLabel={detail ? t("detailColClass") : t("colCohort")}
          onChange={setCohortId}
          options={[
            { value: "", label: t("filterAll") },
            ...assignment.cohorts.map((cohort) => ({ value: String(cohort.id), label: cohort.name })),
          ]}
        />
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
                <th className="px-3 py-2 font-semibold">{detail ? t("detailColClass") : t("colCohort")}</th>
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
                  <td className="px-3 py-3 text-ink/65">{(detail ? formatInstructorDateTime(learner.submitted_at, locale) : formatDateTime(learner.submitted_at)) ?? "—"}</td>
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

function CohortDeadlinesEditor({
  assignment,
  onUpdated,
  notify,
}: {
  assignment: InstructorAssignment;
  onUpdated: (assignment: InstructorAssignment) => void;
  notify: (toast: ToastState) => void;
}) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const initial = useMemo(() => {
    const map: Record<number, string> = {};
    for (const cohort of assignment.cohorts) {
      const override = assignment.cohort_deadlines.find((item) => item.cohort_id === cohort.id);
      map[cohort.id] = toLocalInputValue(override?.due_at);
    }
    return map;
    // Initial values only; local edits own the fields after mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignment.id]);
  const [values, setValues] = useState<Record<number, string>>(initial);
  const [errors, setErrors] = useState<Record<number, string | null>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  async function save(cohortId: number, clear: boolean) {
    const raw = clear ? "" : (values[cohortId] ?? "");
    if (raw && Number.isNaN(new Date(raw).getTime())) {
      setErrors((current) => ({ ...current, [cohortId]: tv("cohortDeadlineInvalid") }));
      notify({ title: t("toastAssignmentFixTitle"), message: tv("cohortDeadlineInvalid"), tone: "warning" });
      return;
    }
    setErrors((current) => ({ ...current, [cohortId]: null }));
    setSavingId(cohortId);
    try {
      const updated = await setCohortDeadline(assignment.id, cohortId, raw ? new Date(raw).toISOString() : null);
      onUpdated(updated);
      if (clear) setValues((current) => ({ ...current, [cohortId]: "" }));
      notify(
        raw
          ? { title: t("toastCohortDeadlineSavedTitle"), message: t("toastCohortDeadlineSavedMessage"), tone: "success" }
          : { title: t("toastCohortDeadlineClearedTitle"), message: t("toastCohortDeadlineClearedMessage"), tone: "success" },
      );
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (fields.due_at) setErrors((current) => ({ ...current, [cohortId]: tv("cohortDeadlineInvalid") }));
      notify({ title: t("toastCohortDeadlineFailedTitle"), message: t("toastCohortDeadlineFailedMessage"), tone: "error" });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="mt-4 border-t border-navy/10 pt-4">
      <h4 className="flex items-center gap-1.5 text-sm font-bold text-navy">
        <ClockIcon className="h-4 w-4" /> {t("cohortDeadlines")}
      </h4>
      <p className="mt-1 text-sm text-ink/60">{t("cohortDeadlinesHint")}</p>
      <p className="mt-1 text-sm text-ink/60">
        {t("dueLabel")}: {formatDateTime(assignment.due_at) ?? t("noDeadline")}
      </p>
      {assignment.cohorts.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-mist px-4 py-4 text-sm text-ink/65">{t("cohortsEmpty")}</p>
      ) : (
        <div className="mt-2 divide-y divide-navy/5">
          {assignment.cohorts.map((cohort) => {
            const override = assignment.cohort_deadlines.find((item) => item.cohort_id === cohort.id);
            const errorId = `cohort-deadline-${assignment.id}-${cohort.id}-error`;
            return (
              <div key={cohort.id} className="py-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-44 flex-1">
                    <label htmlFor={`cohort-deadline-${assignment.id}-${cohort.id}`} className="text-sm font-semibold text-ink">
                      {cohort.name}
                    </label>
                    <span className="block text-xs text-ink/50">
                      {override?.due_at ? formatDateTime(override.due_at) : t("cohortDeadlineDefault")}
                    </span>
                    <input
                      id={`cohort-deadline-${assignment.id}-${cohort.id}`}
                      type="datetime-local"
                      value={values[cohort.id] ?? ""}
                      onChange={(event) => {
                        setValues((current) => ({ ...current, [cohort.id]: event.target.value }));
                        setErrors((current) => ({ ...current, [cohort.id]: null }));
                      }}
                      aria-invalid={Boolean(errors[cohort.id])}
                      aria-describedby={errorId}
                      className={`mt-2 w-full rounded-2xl bg-white px-3 py-2.5 text-sm text-ink outline-none ring-navy/20 focus:ring-2 ${errors[cohort.id] ? inputErrorRing : ""}`}
                    />
                    <FieldError id={errorId} message={errors[cohort.id]} />
                  </div>
                  <div className="flex gap-2 pb-6">
                    <button
                      type="button"
                      disabled={savingId === cohort.id}
                      onClick={() => save(cohort.id, false)}
                      className="cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {t("cohortDeadlineSave")}
                    </button>
                    <button
                      type="button"
                      disabled={savingId === cohort.id}
                      onClick={() => save(cohort.id, true)}
                      className="cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {t("cohortDeadlineClear")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type FormState = {
  pathModuleId: string;
  title: string;
  instructions: string;
  required: boolean;
  dueAt: string;
  latePolicy: LatePolicy;
  maxAttempts: string;
  submissionModes: SubmissionMode[];
  allowedFileTypes: string[];
  maxFileSizeMb: string;
  maxFiles: string;
};

const emptyForm: FormState = {
  pathModuleId: "",
  title: "",
  instructions: "",
  required: true,
  dueAt: "",
  latePolicy: "allow_late",
  maxAttempts: "",
  submissionModes: ["text", "file", "url"],
  allowedFileTypes: [...FILE_TYPE_WHITELIST],
  maxFileSizeMb: "10",
  maxFiles: "5",
};

export function InstructorAssignments({ canManageHint }: { canManageHint: boolean }) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const [assignments, setAssignments] = useState<InstructorAssignment[] | null>(null);
  const [payloadModules, setPayloadModules] = useState<InstructorModule[]>([]);
  const [payloadCanManage, setPayloadCanManage] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [courseId, setCourseId] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("course") ?? "",
  );
  const [status, setStatus] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("status") ?? "",
  );
  // Filters live on the URL so Back from a detail page restores them.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (courseId) url.searchParams.set("course", courseId); else url.searchParams.delete("course");
    if (status) url.searchParams.set("status", status); else url.searchParams.delete("status");
    window.history.replaceState(null, "", url);
  }, [courseId, status]);
  const [formTarget, setFormTarget] = useState<InstructorAssignment | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [learnersFor, setLearnersFor] = useState<number | null>(null);
  const [deadlinesFor, setDeadlinesFor] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InstructorAssignment | null>(null);
  const [toast, setToast] = useState<ToastState>(null);

  const canManage = payloadCanManage ?? canManageHint;

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const data = await fetchInstructorAssignments();
      setAssignments(data.assignments);
      setPayloadModules(data.modules ?? []);
      setPayloadCanManage(data.can_manage ?? data.assignments.find((item) => item.can_manage !== undefined)?.can_manage ?? null);
    } catch {
      setLoadError(true);
      setToast({ title: t("toastAssignmentsLoadFailedTitle"), message: t("toastAssignmentsLoadFailedMessage"), tone: "error" });
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const modules = useMemo(() => {
    const map = new Map<number, InstructorModule & { label: string }>();
    for (const module of payloadModules) {
      map.set(module.id, { ...module, label: `${module.title} · ${module.learning_path.title}` });
    }
    for (const assignment of assignments ?? []) {
      if (!map.has(assignment.module.id)) {
        map.set(assignment.module.id, {
          id: assignment.module.id,
          title: assignment.module.title,
          sort_order: 0,
          learning_path_id: assignment.module.learning_path.id,
          learning_path: assignment.module.learning_path,
          lessons: [],
          label: `${assignment.module.title} · ${assignment.module.learning_path.title}`,
        });
      }
    }
    return [...map.values()];
  }, [assignments, payloadModules]);

  const courses = useMemo(() => {
    const map = new Map<number, string>();
    for (const assignment of assignments ?? []) map.set(assignment.module.learning_path.id, assignment.module.learning_path.title);
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [assignments]);

  // Mẫu A: course -> chapter -> lessons/assignments, each scope sorted
  // by its own sort_order so drag-drop and position picks act in-chapter.
  const grouped = useMemo(() => {
    const bySort = <T extends { sort_order?: number; id: number }>(items: T[]) =>
      [...items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id);
    const courseMap = new Map<number, { pathId: number; pathTitle: string; chapters: Array<{ module: (typeof modules)[number]; assignments: InstructorAssignment[]; lessons: NonNullable<InstructorModule["lessons"]> }> }>();
    for (const module of modules) {
      const pathId = module.learning_path.id;
      if (courseId && String(pathId) !== courseId) continue;
      if (!courseMap.has(pathId)) courseMap.set(pathId, { pathId, pathTitle: module.learning_path.title, chapters: [] });
      const chapterAssignments = bySort(
        (assignments ?? []).filter(
          (assignment) => assignment.path_module_id === module.id && (!status || assignment.status === status),
        ),
      );
      courseMap.get(pathId)!.chapters.push({
        module,
        assignments: chapterAssignments,
        lessons: bySort(module.lessons ?? []),
      });
    }
    for (const course of courseMap.values()) {
      course.chapters.sort((a, b) => (a.module.sort_order ?? 0) - (b.module.sort_order ?? 0) || a.module.id - b.module.id);
    }
    return [...courseMap.values()].filter((course) => course.chapters.length > 0);
  }, [assignments, modules, courseId, status]);

  const reorderEnabled = canManage && !status;
  const [dragItem, setDragItem] = useState<{ kind: "assignment" | "lesson" | "chapter"; scopeId: number; id: number } | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);

  async function applyAssignmentOrder(moduleId: number, orderedIds: number[]) {
    const snapshot = assignments;
    setAssignments((current) =>
      (current ?? []).map((item) =>
        item.path_module_id === moduleId ? { ...item, sort_order: orderedIds.indexOf(item.id) + 1 } : item,
      ),
    );
    setReordering(true);
    try {
      await reorderModuleAssignments(moduleId, orderedIds);
      setToast({ title: t("toastReorderSavedTitle"), message: t("toastReorderSavedMessage"), tone: "success" });
    } catch {
      setAssignments(snapshot);
      setToast({ title: t("toastReorderFailedTitle"), message: t("toastReorderFailedMessage"), tone: "error" });
    } finally {
      setReordering(false);
    }
  }

  async function applyLessonOrder(moduleId: number, orderedIds: number[]) {
    const snapshot = payloadModules;
    setPayloadModules((current) =>
      current.map((module) =>
        module.id === moduleId
          ? { ...module, lessons: (module.lessons ?? []).map((lesson) => ({ ...lesson, sort_order: orderedIds.indexOf(lesson.id) + 1 })) }
          : module,
      ),
    );
    setReordering(true);
    try {
      await reorderModuleLessons(moduleId, orderedIds);
      setToast({ title: t("toastReorderSavedTitle"), message: t("toastLessonReorderSavedMessage"), tone: "success" });
    } catch {
      setPayloadModules(snapshot);
      setToast({ title: t("toastReorderFailedTitle"), message: t("toastReorderFailedMessage"), tone: "error" });
    } finally {
      setReordering(false);
    }
  }

  async function applyChapterOrder(pathId: number, orderedIds: number[]) {
    const snapshot = payloadModules;
    setPayloadModules((current) =>
      current.map((module) =>
        module.learning_path.id === pathId ? { ...module, sort_order: orderedIds.indexOf(module.id) + 1 } : module,
      ),
    );
    setReordering(true);
    try {
      await reorderPathModules(pathId, orderedIds);
      setToast({ title: t("toastReorderSavedTitle"), message: t("toastChapterReorderSavedMessage"), tone: "success" });
    } catch {
      setPayloadModules(snapshot);
      setToast({ title: t("toastReorderFailedTitle"), message: t("toastReorderFailedMessage"), tone: "error" });
    } finally {
      setReordering(false);
    }
  }

  /** Drag = insert at target; position select = swap with the occupant. */
  function movedIds(ids: number[], fromId: number, toIndex: number): number[] {
    const next = [...ids];
    const from = next.indexOf(fromId);
    if (from < 0 || from === toIndex) return ids;
    next.splice(from, 1);
    next.splice(toIndex, 0, fromId);
    return next;
  }

  function swappedIds(ids: number[], id: number, toIndex: number): number[] {
    const next = [...ids];
    const from = next.indexOf(id);
    if (from < 0 || from === toIndex) return ids;
    [next[from], next[toIndex]] = [next[toIndex], next[from]];
    return next;
  }

  function positionSelect(
    items: Array<{ id: number; title: string }>,
    currentId: number,
    onSwap: (orderedIds: number[]) => void,
  ) {
    const ids = items.map((item) => item.id);
    const index = ids.indexOf(currentId);
    return (
      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-ink/60">
        {t("positionLabel")}
        <select
          value={index}
          disabled={!reorderEnabled || reordering || items.length < 2}
          aria-label={`${t("positionLabel")} — ${items[index]?.title ?? ""}`}
          onChange={(event) => onSwap(swappedIds(ids, currentId, Number(event.target.value)))}
          className="max-w-56 cursor-pointer rounded-full border border-navy/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy outline-none focus:border-navy/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {items.map((item, itemIndex) => (
            <option key={item.id} value={itemIndex}>
              {t("positionOccupied", { position: itemIndex + 1, title: item.title })}
            </option>
          ))}
        </select>
      </label>
    );
  }

  function dragHandle(kind: "assignment" | "lesson" | "chapter", scopeId: number, id: number, title: string) {
    if (!reorderEnabled) return null;
    return (
      <span
        draggable={!reordering}
        role="button"
        aria-label={`${t("dragToReorder")}: ${title}`}
        title={t("dragToReorder")}
        onDragStart={(event) => {
          setDragItem({ kind, scopeId, id });
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", String(id));
        }}
        onDragEnd={() => {
          setDragItem(null);
          setDragOverId(null);
        }}
        className="inline-flex h-9 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-ink/40 hover:bg-navy/5 hover:text-navy active:cursor-grabbing"
      >
        <GripIcon className="h-5 w-5" />
      </span>
    );
  }

  function dropProps(kind: "assignment" | "lesson" | "chapter", scopeId: number, targetIndex: number, ids: number[], onMove: (orderedIds: number[]) => void) {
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

  function replaceAssignment(updated: InstructorAssignment) {
    setAssignments((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)));
  }

  function openCreate() {
    setForm({ ...emptyForm, pathModuleId: modules[0] ? String(modules[0].id) : "" });
    setFieldErrors({});
    setFormTarget("new");
  }

  function openEdit(assignment: InstructorAssignment) {
    setForm({
      pathModuleId: String(assignment.path_module_id),
      title: assignment.title,
      instructions: assignment.instructions ?? "",
      required: assignment.required,
      dueAt: toLocalInputValue(assignment.due_at),
      latePolicy: assignment.late_policy,
      maxAttempts: assignment.max_attempts === null ? "" : String(assignment.max_attempts),
      submissionModes: assignmentModes(assignment),
      allowedFileTypes: assignmentFileTypes(assignment),
      maxFileSizeMb: String(assignmentMaxFileSizeMb(assignment)),
      maxFiles: String(assignmentMaxFiles(assignment)),
    });
    setFieldErrors({});
    setFormTarget(assignment);
  }

  function validate(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!form.pathModuleId) errors.path_module_id = tv("chooseAssignmentModule");
    if (!form.title.trim()) errors.title = tv("enterAssignmentTitle");
    else if (form.title.trim().length > 255) errors.title = tv("assignmentTitleTooLong");
    if (form.instructions.length > 5000) errors.instructions = tv("assignmentInstructionsTooLong");
    if (form.dueAt && Number.isNaN(new Date(form.dueAt).getTime())) errors.due_at = tv("assignmentDueAtInvalid");
    if (form.maxAttempts.trim() && !/^[1-9]\d*$/.test(form.maxAttempts.trim())) {
      errors.max_attempts = tv("assignmentMaxAttemptsInvalid");
    }
    if (form.latePolicy !== "allow_late" && form.latePolicy !== "lock_after_due") {
      errors.late_policy = tv("assignmentLatePolicyInvalid");
    }
    if (form.submissionModes.length === 0) errors.submission_modes = tv("chooseSubmissionMode");
    if (form.submissionModes.includes("file")) {
      if (form.allowedFileTypes.length === 0) errors.allowed_file_types = tv("chooseAllowedFileType");
      const size = Number(form.maxFileSizeMb);
      if (!form.maxFileSizeMb.trim() || Number.isNaN(size) || size <= 0 || size > 25) {
        errors.max_file_size_mb = tv("maxFileSizeMbInvalid");
      }
      if (!/^\d+$/.test(form.maxFiles.trim()) || Number(form.maxFiles) < 1 || Number(form.maxFiles) > 50) {
        errors.max_files = tv("maxFilesInvalid");
      }
    }
    return errors;
  }

  async function saveForm() {
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setToast({ title: t("toastAssignmentFixTitle"), message: Object.values(errors)[0], tone: "warning" });
      return;
    }
    const input: AssignmentInput = {
      path_module_id: Number(form.pathModuleId),
      title: form.title.trim(),
      instructions: form.instructions.trim() || null,
      required: form.required,
      // Position is managed by drag-drop / position picker in the chapter
      // list; a new assignment appends at the end of its chapter.
      sort_order:
        formTarget === "new"
          ? Math.max(0, ...(assignments ?? []).filter((item) => item.path_module_id === Number(form.pathModuleId)).map((item) => item.sort_order)) + 1
          : (formTarget?.sort_order ?? 0),
      due_at: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      late_policy: form.latePolicy,
      max_attempts: form.maxAttempts.trim() ? Number(form.maxAttempts) : null,
      submission_modes: form.submissionModes,
      allowed_file_types: form.allowedFileTypes,
      max_file_size_mb: Number(form.maxFileSizeMb) || 10,
      max_files: Number(form.maxFiles) || 5,
    };
    setSaving(true);
    try {
      if (formTarget === "new") {
        const created = await createInstructorAssignment(input);
        setAssignments((current) => [...(current ?? []), created]);
        setToast({ title: t("toastAssignmentCreatedTitle"), message: t("toastAssignmentCreatedMessage"), tone: "success" });
      } else if (formTarget) {
        replaceAssignment(await updateInstructorAssignment(formTarget.id, input));
        setToast({ title: t("toastAssignmentUpdatedTitle"), message: t("toastAssignmentUpdatedMessage"), tone: "success" });
      }
      setFormTarget(null);
      setFieldErrors({});
    } catch (error) {
      const fields = fieldErrorsOf(error);
      const mapped: Record<string, string> = {};
      if (fields.path_module_id) mapped.path_module_id = tv("chooseAssignmentModule");
      if (fields.title) mapped.title = form.title.trim() ? tv("assignmentTitleTooLong") : tv("enterAssignmentTitle");
      if (fields.instructions) mapped.instructions = tv("assignmentInstructionsTooLong");
      if (fields.due_at) mapped.due_at = tv("assignmentDueAtInvalid");
      if (fields.max_attempts) mapped.max_attempts = tv("assignmentMaxAttemptsInvalid");
      if (fields.late_policy) mapped.late_policy = tv("assignmentLatePolicyInvalid");
      const fieldKeys = Object.keys(fields);
      if (fieldKeys.some((key) => key.startsWith("submission_modes"))) mapped.submission_modes = tv("chooseSubmissionMode");
      if (fieldKeys.some((key) => key.startsWith("allowed_file_types"))) mapped.allowed_file_types = tv("chooseAllowedFileType");
      if (fields.max_file_size_mb) mapped.max_file_size_mb = tv("maxFileSizeMbInvalid");
      if (fields.max_files) mapped.max_files = tv("maxFilesInvalid");
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
        setToast({ title: t("toastAssignmentFixTitle"), message: Object.values(mapped)[0], tone: "warning" });
      } else {
        setToast({ title: t("toastAssignmentSaveFailedTitle"), message: t("toastAssignmentSaveFailedMessage"), tone: "error" });
      }
    } finally {
      setSaving(false);
    }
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

  const inputClass = (field: string) =>
    `mt-2 w-full rounded-2xl bg-white px-3 py-2.5 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 ${fieldErrors[field] ? inputErrorRing : ""}`;

  function renderAssignmentForm() {
    if (!formTarget) return null;
    return (
      <div className={`mt-5 rounded-3xl p-5 ${formTarget === "new" ? "bg-white" : "bg-mist"}`}>
        <h3 className="text-base font-bold text-ink">
          {formTarget === "new" ? t("assignmentFormCreateTitle") : t("assignmentFormEditTitle")}
        </h3>
        {modules.length === 0 ? (
          <div className="mt-3 rounded-2xl bg-mist p-4">
            <p className="text-sm font-semibold text-ink">{t("assignmentNoModules")}</p>
            <p className="mt-1 text-sm leading-6 text-ink/65">{t("assignmentNoModulesNote")}</p>
          </div>
        ) : null}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <span className="text-sm font-semibold text-ink">{t("fieldModule")}</span>
            <div className="mt-2">
              <Select
                value={form.pathModuleId}
                ariaLabel={t("fieldModule")}
                onChange={(value) => {
                  setForm((current) => ({ ...current, pathModuleId: value }));
                  setFieldErrors((current) => ({ ...current, path_module_id: null }));
                }}
                options={modules.map((module) => ({ value: String(module.id), label: module.label }))}
              />
            </div>
            <FieldError id="assignment-module-error" message={fieldErrors.path_module_id} />
          </div>
          <div>
            <label htmlFor="assignment-title" className="text-sm font-semibold text-ink">{t("fieldAssignmentTitle")}</label>
            <input
              id="assignment-title"
              value={form.title}
              onChange={(event) => {
                setForm((current) => ({ ...current, title: event.target.value }));
                setFieldErrors((current) => ({ ...current, title: null }));
              }}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby="assignment-title-error"
              className={inputClass("title")}
            />
            <FieldError id="assignment-title-error" message={fieldErrors.title} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="assignment-instructions" className="text-sm font-semibold text-ink">{t("fieldInstructions")}</label>
            <textarea
              id="assignment-instructions"
              value={form.instructions}
              rows={4}
              onChange={(event) => {
                setForm((current) => ({ ...current, instructions: event.target.value }));
                setFieldErrors((current) => ({ ...current, instructions: null }));
              }}
              aria-invalid={Boolean(fieldErrors.instructions)}
              aria-describedby="assignment-instructions-error"
              className={inputClass("instructions")}
            />
            <FieldError id="assignment-instructions-error" message={fieldErrors.instructions} />
          </div>
          <div>
            <label htmlFor="assignment-due-at" className="text-sm font-semibold text-ink">{t("fieldDueAt")}</label>
            <input
              id="assignment-due-at"
              type="datetime-local"
              value={form.dueAt}
              onChange={(event) => {
                setForm((current) => ({ ...current, dueAt: event.target.value }));
                setFieldErrors((current) => ({ ...current, due_at: null }));
              }}
              aria-invalid={Boolean(fieldErrors.due_at)}
              aria-describedby="assignment-due-at-error"
              className={inputClass("due_at")}
            />
            <p className="text-xs text-ink/55">{t("fieldDueAtHint")}</p>
            <FieldError id="assignment-due-at-error" message={fieldErrors.due_at} />
          </div>
          <div>
            <span className="text-sm font-semibold text-ink">{t("fieldLatePolicy")}</span>
            <div className="mt-2">
              <Select
                value={form.latePolicy}
                ariaLabel={t("fieldLatePolicy")}
                onChange={(value) => {
                  setForm((current) => ({ ...current, latePolicy: value as LatePolicy }));
                  setFieldErrors((current) => ({ ...current, late_policy: null }));
                }}
                options={[
                  { value: "allow_late", label: t("latePolicyAllow") },
                  { value: "lock_after_due", label: t("latePolicyBlock") },
                ]}
              />
            </div>
            <FieldError id="assignment-late-policy-error" message={fieldErrors.late_policy} />
          </div>
          <div>
            <label htmlFor="assignment-max-attempts" className="text-sm font-semibold text-ink">{t("fieldMaxAttempts")}</label>
            <input
              id="assignment-max-attempts"
              inputMode="numeric"
              value={form.maxAttempts}
              onChange={(event) => {
                setForm((current) => ({ ...current, maxAttempts: event.target.value }));
                setFieldErrors((current) => ({ ...current, max_attempts: null }));
              }}
              aria-invalid={Boolean(fieldErrors.max_attempts)}
              aria-describedby="assignment-max-attempts-error"
              className={inputClass("max_attempts")}
            />
            <p className="text-xs text-ink/55">{t("fieldMaxAttemptsHint")}</p>
            <FieldError id="assignment-max-attempts-error" message={fieldErrors.max_attempts} />
          </div>
          <div className="sm:col-span-2">
            <span className="text-sm font-semibold text-ink">{t("fieldSubmissionModes")}</span>
            <p className="mt-1 text-xs leading-5 text-ink/55">{t("fieldSubmissionModesHint")}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {SUBMISSION_MODES.map((mode) => {
                const checked = form.submissionModes.includes(mode);
                return (
                  <label
                    key={mode}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-2xl p-3.5 ${checked ? "bg-navy/5 ring-1 ring-navy/40" : "bg-mist"}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => {
                        setForm((current) => ({
                          ...current,
                          submissionModes: event.target.checked
                            ? [...current.submissionModes, mode]
                            : current.submissionModes.filter((item) => item !== mode),
                        }));
                        setFieldErrors((current) => ({ ...current, submission_modes: null }));
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#123B6D]"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-ink">
                        {mode === "text" ? t("submissionModeText") : mode === "file" ? t("submissionModeFile") : t("submissionModeUrl")}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-ink/60">
                        {mode === "text" ? t("submissionModeTextHint") : mode === "file" ? t("submissionModeFileHint") : t("submissionModeUrlHint")}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <FieldError id="assignment-submission-modes-error" message={fieldErrors.submission_modes} />
          </div>
          {form.submissionModes.includes("file") ? (
            <>
              <div className="sm:col-span-2">
                <span className="text-sm font-semibold text-ink">{t("fieldAllowedFileTypes")}</span>
                <p className="mt-1 text-xs leading-5 text-ink/55">{t("fieldAllowedFileTypesHint")}</p>
                <div className="mt-2 space-y-2.5">
                  {FILE_TYPE_GROUPS.map((group) => {
                    const allActive = group.types.every((type) => form.allowedFileTypes.includes(type));
                    return (
                      <div key={group.labelKey} className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          aria-pressed={allActive}
                          onClick={() => {
                            setForm((current) => ({
                              ...current,
                              allowedFileTypes: allActive
                                ? current.allowedFileTypes.filter((item) => !group.types.includes(item))
                                : [...new Set([...current.allowedFileTypes, ...group.types])],
                            }));
                            setFieldErrors((current) => ({ ...current, allowed_file_types: null }));
                          }}
                          className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold transition ${allActive ? "bg-teal-brand text-white" : "bg-navy/10 text-navy hover:bg-navy/15"}`}
                        >
                          {t(group.labelKey)}
                        </button>
                        {group.types.map((type) => {
                          const active = form.allowedFileTypes.includes(type);
                          return (
                            <button
                              key={type}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setForm((current) => ({
                                  ...current,
                                  allowedFileTypes: active
                                    ? current.allowedFileTypes.filter((item) => item !== type)
                                    : [...current.allowedFileTypes, type],
                                }));
                                setFieldErrors((current) => ({ ...current, allowed_file_types: null }));
                              }}
                              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold uppercase transition ${active ? "bg-navy text-white" : "bg-mist text-ink/50 hover:bg-navy/5"}`}
                            >
                              {type}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={form.allowedFileTypes.length === FILE_TYPE_WHITELIST.length}
                    onClick={() => {
                      setForm((current) => ({
                        ...current,
                        allowedFileTypes: current.allowedFileTypes.length === FILE_TYPE_WHITELIST.length ? [] : [...FILE_TYPE_WHITELIST],
                      }));
                      setFieldErrors((current) => ({ ...current, allowed_file_types: null }));
                    }}
                    className="cursor-pointer rounded-full bg-navy/10 px-3.5 py-1.5 text-xs font-bold text-navy hover:bg-navy/15"
                  >
                    {t("fileSelectAll")}
                  </button>
                </div>
                <FieldError id="assignment-allowed-file-types-error" message={fieldErrors.allowed_file_types} />
              </div>
              <div>
                <label htmlFor="assignment-max-file-size" className="text-sm font-semibold text-ink">{t("fieldMaxFileSizeMb")}</label>
                <input
                  id="assignment-max-file-size"
                  inputMode="decimal"
                  value={form.maxFileSizeMb}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, maxFileSizeMb: event.target.value }));
                    setFieldErrors((current) => ({ ...current, max_file_size_mb: null }));
                  }}
                  aria-invalid={Boolean(fieldErrors.max_file_size_mb)}
                  aria-describedby="assignment-max-file-size-error"
                  className={inputClass("max_file_size_mb")}
                />
                <p className="text-xs text-ink/55">{t("fieldMaxFileSizeMbHint")}</p>
                <FieldError id="assignment-max-file-size-error" message={fieldErrors.max_file_size_mb} />
              </div>
              <div>
                <label htmlFor="assignment-max-files" className="text-sm font-semibold text-ink">{t("fieldMaxFiles")}</label>
                <input
                  id="assignment-max-files"
                  inputMode="numeric"
                  value={form.maxFiles}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, maxFiles: event.target.value }));
                    setFieldErrors((current) => ({ ...current, max_files: null }));
                  }}
                  aria-invalid={Boolean(fieldErrors.max_files)}
                  aria-describedby="assignment-max-files-error"
                  className={inputClass("max_files")}
                />
                <p className="text-xs text-ink/55">{t("fieldMaxFilesHint")}</p>
                <FieldError id="assignment-max-files-error" message={fieldErrors.max_files} />
              </div>
            </>
          ) : null}
          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-mist p-4">
              <input
                type="checkbox"
                checked={form.required}
                onChange={(event) => setForm((current) => ({ ...current, required: event.target.checked }))}
                className="mt-0.5 h-4 w-4 accent-[#16265c]"
              />
              <span>
                <span className="block text-sm font-semibold text-ink">{t("fieldRequired")}</span>
                <span className="mt-0.5 block text-sm text-ink/60">{t("fieldRequiredHint")}</span>
              </span>
            </label>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving || modules.length === 0}
            onClick={saveForm}
            className="cursor-pointer rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t("saveAssignment")}
          </button>
          <button
            type="button"
            onClick={() => setFormTarget(null)}
            className="cursor-pointer rounded-full bg-mist px-5 py-2.5 text-sm font-semibold text-navy"
          >
            {t("cancel")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <section aria-label={t("assignmentsTitle")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-navy">{t("assignmentsTitle")}</h2>
          <p className="mt-1 text-sm text-ink/60">{t("assignmentsSubtitle")}</p>
          {!canManage ? (
            <p className="mt-2 inline-block rounded-full bg-mist px-3 py-1 text-xs font-bold text-navy">{t("workspaceViewOnly")}</p>
          ) : null}
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
          >
            <PlusIcon className="h-4 w-4" /> {t("assignmentCreate")}
          </button>
        ) : null}
      </div>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      {!canManage ? <p className="mt-3 text-sm text-ink/60">{t("workspaceViewOnlyNote")}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Select
          value={courseId}
          ariaLabel={t("filterCourse")}
          onChange={setCourseId}
          options={[{ value: "", label: t("allCourses") }, ...courses.map((course) => ({ value: String(course.id), label: course.title }))]}
        />
        <Select
          value={status}
          ariaLabel={t("filterStatus")}
          onChange={setStatus}
          options={[
            { value: "", label: t("filterAll") },
            { value: "draft", label: t("assignmentStatus.draft") },
            { value: "published", label: t("assignmentStatus.published") },
            { value: "archived", label: t("assignmentStatus.archived") },
          ]}
        />
      </div>

      {formTarget === "new" ? renderAssignmentForm() : null}

      {loadError ? (
        <div className="mt-5 rounded-3xl bg-white px-5 py-6 text-center">
          <p className="text-sm font-medium text-ink/70">{t("assignmentsLoadError")}</p>
          <button type="button" onClick={load} className="mt-3 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {t("retry")}
          </button>
        </div>
      ) : assignments === null ? (
        <AssignmentsSkeleton />
      ) : grouped.length === 0 ? (
        <p className="mt-5 rounded-3xl bg-white px-5 py-6 text-center text-sm font-medium text-ink/65">{t("assignmentsEmpty")}</p>
      ) : (
        grouped.map((course) => (
          <div key={course.pathId} className="mt-6">
            <h3 className="text-sm font-bold uppercase tracking-wide text-ink/50">{course.pathTitle}</h3>
            {status ? <p className="mt-2 text-sm text-ink/60">{t("reorderDisabledFiltered")}</p> : null}
            <div className="mt-3 space-y-4">
              {course.chapters.map((chapter, chapterIndex) => (
                <section
                  key={chapter.module.id}
                  {...dropProps("chapter", course.pathId, chapterIndex, course.chapters.map((item) => item.module.id), (ids) => applyChapterOrder(course.pathId, ids))}
                  className={`rounded-3xl bg-white p-5 ${dragItem?.kind === "chapter" && dragItem.id === chapter.module.id ? "opacity-50" : ""} ${dragOverId === chapter.module.id && dragItem?.kind === "chapter" && dragItem.id !== chapter.module.id ? "outline-2 outline-dashed outline-navy/50" : ""}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {dragHandle("chapter", course.pathId, chapter.module.id, chapter.module.title)}
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm font-extrabold text-white">
                      {chapterIndex + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-ink">{chapter.module.title}</h4>
                      <p className="text-xs text-ink/55">{t("chapterAssignmentsHint")}</p>
                    </div>
                    {positionSelect(course.chapters.map((item) => item.module), chapter.module.id, (ids) => applyChapterOrder(course.pathId, ids))}
                  </div>

                  <h5 className="mt-5 text-xs font-bold uppercase tracking-wide text-ink/45">{t("chapterLessons")}</h5>
                  {chapter.lessons.length === 0 ? (
                    <p className="mt-2 rounded-2xl bg-mist px-4 py-3 text-sm text-ink/60">{t("chapterEmptyLessons")}</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {chapter.lessons.map((lesson, lessonIndex) => (
                        <div
                          key={lesson.id}
                          {...dropProps("lesson", chapter.module.id, lessonIndex, chapter.lessons.map((item) => item.id), (ids) => applyLessonOrder(chapter.module.id, ids))}
                          className={`flex flex-wrap items-center gap-2 rounded-2xl bg-mist px-3 py-2 ${dragItem?.kind === "lesson" && dragItem.id === lesson.id ? "opacity-50" : ""} ${dragOverId === lesson.id && dragItem?.kind === "lesson" && dragItem.id !== lesson.id ? "outline-2 outline-dashed outline-navy/50" : ""}`}
                        >
                          {dragHandle("lesson", chapter.module.id, lesson.id, lesson.title)}
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy text-xs font-extrabold text-white">{lessonIndex + 1}</span>
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{lesson.title}</span>
                          {positionSelect(chapter.lessons, lesson.id, (ids) => applyLessonOrder(chapter.module.id, ids))}
                        </div>
                      ))}
                    </div>
                  )}

                  <h5 className="mt-5 text-xs font-bold uppercase tracking-wide text-ink/45">{t("chapterAssignments")}</h5>
                  {chapter.assignments.length === 0 ? (
                    <p className="mt-2 rounded-2xl bg-mist px-4 py-3 text-sm text-ink/60">{t("chapterEmptyAssignments")}</p>
                  ) : (
                    <div className="mt-2 space-y-3">
              {chapter.assignments.map((assignment, assignmentIndex) => {
                const manage = assignment.can_manage ?? canManage;
                return (
                  <article
                      key={assignment.id}
                      {...dropProps("assignment", chapter.module.id, assignmentIndex, chapter.assignments.map((item) => item.id), (ids) => applyAssignmentOrder(chapter.module.id, ids))}
                      className={`rounded-3xl bg-mist p-5 ${dragItem?.kind === "assignment" && dragItem.id === assignment.id ? "opacity-50" : ""} ${dragOverId === assignment.id && dragItem?.id !== assignment.id ? "outline-2 outline-dashed outline-navy/50" : ""}`}
                    >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      {dragHandle("assignment", chapter.module.id, assignment.id, assignment.title)}
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm font-extrabold text-white" aria-label={t("positionCurrent", { position: assignmentIndex + 1 })}>
                        {assignmentIndex + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/me/instructor/assignments/${assignment.id}?tab=submissions&from=${encodeURIComponent(`section=assignments${courseId ? `&course=${courseId}` : ""}${status ? `&status=${status}` : ""}`)}`}
                            className="cursor-pointer font-bold text-ink underline-offset-4 hover:text-navy hover:underline"
                          >
                            {assignment.title}
                          </Link>
                          <AssignmentStatusBadge status={assignment.status} />
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${assignment.required ? "bg-navy/10 text-navy" : "bg-mist text-ink/55"}`}>
                            {assignment.required ? t("requiredBadge") : t("optionalBadge")}
                          </span>
                        </p>
                        <p className="mt-1 text-sm text-ink/60">
                          {assignment.module.title} · {t("submissionsCount", { count: assignment.submissions_count })}
                        </p>
                        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink/60">
                          <span className="inline-flex items-center gap-1">
                            <ClockIcon className="h-4 w-4" />
                            {t("dueLabel")}: {formatDateTime(assignment.due_at) ?? t("noDeadline")}
                          </span>
                          <span>{assignment.late_policy === "lock_after_due" ? t("latePolicyBlock") : t("latePolicyAllow")}</span>
                          <span>
                            {assignment.max_attempts === null
                              ? t("unlimitedAttempts")
                              : t("maxAttemptsLabel", { count: assignment.max_attempts })}
                          </span>
                        </p>
                        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink/60">
                          <span>
                            {t("submissionModesSummary", {
                              modes: assignmentModes(assignment)
                                .map((mode) =>
                                  mode === "text" ? t("submissionModeText") : mode === "file" ? t("submissionModeFile") : t("submissionModeUrl"),
                                )
                                .join(" · "),
                            })}
                          </span>
                          {assignmentModes(assignment).includes("file") ? (
                            <span>
                              {t("submissionFileLimitsSummary", {
                                count: assignmentMaxFiles(assignment),
                                size: assignmentMaxFileSizeMb(assignment),
                                types: assignmentFileTypes(assignment).join(", "),
                              })}
                            </span>
                          ) : null}
                        </p>
                        {assignment.instructions ? (
                          <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink/70">{assignment.instructions}</p>
                        ) : null}
                      </div>
                      {positionSelect(chapter.assignments, assignment.id, (ids) => applyAssignmentOrder(chapter.module.id, ids))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setLearnersFor(learnersFor === assignment.id ? null : assignment.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy"
                      >
                        <UsersIcon className="h-4 w-4" />
                        {learnersFor === assignment.id ? t("hideLearners") : t("viewLearners")}
                      </button>
                      {manage ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(assignment)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy"
                          >
                            <PencilIcon className="h-4 w-4" /> {t("assignmentEdit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeadlinesFor(deadlinesFor === assignment.id ? null : assignment.id)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy"
                          >
                            <ClockIcon className="h-4 w-4" /> {t("cohortDeadlines")}
                          </button>
                          {assignment.status === "draft" ? (
                            <button type="button" onClick={() => transition(assignment, "publish")} className="cursor-pointer rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white">
                              {t("assignmentPublish")}
                            </button>
                          ) : null}
                          {assignment.status === "published" ? (
                            <button type="button" onClick={() => transition(assignment, "archive")} className="cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy">
                              {t("assignmentArchive")}
                            </button>
                          ) : null}
                          {assignment.status === "archived" ? (
                            <button type="button" onClick={() => transition(assignment, "reopen")} className="cursor-pointer rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white">
                              {t("assignmentReopen")}
                            </button>
                          ) : null}
                          {assignment.submissions_count === 0 ? (
                            <button type="button" onClick={() => setDeleteTarget(assignment)} className="cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-red-700">
                              {t("assignmentDelete")}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-medium text-ink/50">
                              <FileIcon className="h-4 w-4" /> {t("assignmentDeleteBlocked")}
                            </span>
                          )}
                        </>
                      ) : null}
                    </div>
                    {formTarget !== "new" && formTarget?.id === assignment.id ? renderAssignmentForm() : null}
                    {deadlinesFor === assignment.id && manage ? (
                      <CohortDeadlinesEditor
                        key={assignment.id}
                        assignment={assignment}
                        onUpdated={replaceAssignment}
                        notify={setToast}
                      />
                    ) : null}
                    {learnersFor === assignment.id ? <AssignmentLearnersPanel assignment={assignment} /> : null}
                  </article>
                );
                      })}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </div>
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
