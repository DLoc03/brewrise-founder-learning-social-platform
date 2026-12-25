"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fieldErrorsOf } from "@/lib/api-error";
import {
  createInstructorAssignment,
  deleteInstructorAssignment,
  fetchAssignmentLearners,
  fetchInstructorAssignments,
  setCohortDeadline,
  transitionInstructorAssignment,
  updateInstructorAssignment,
  type AssignmentInput,
  type AssignmentLearner,
  type InstructorAssignment,
  type LatePolicy,
} from "@/lib/learning";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { ClockIcon, FileIcon, PencilIcon, PlusIcon, SearchIcon, UsersIcon } from "./icons";
import { ConfirmDialog, Select } from "./ui";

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
        <div key={index} className="animate-pulse rounded-3xl bg-mist p-5">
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
export function AssignmentLearnersPanel({ assignment }: { assignment: InstructorAssignment }) {
  const t = useTranslations("learning");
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
    <div className="mt-4 rounded-3xl bg-mist p-4 sm:p-5">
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
          ariaLabel={t("colCohort")}
          onChange={setCohortId}
          options={[
            { value: "", label: t("filterAll") },
            ...assignment.cohorts.map((cohort) => ({ value: String(cohort.id), label: cohort.name })),
          ]}
        />
      </div>

      {error ? (
        <div className="mt-4 rounded-2xl bg-white px-4 py-5 text-center">
          <p className="text-sm font-medium text-ink/70">{t("learnersLoadError")}</p>
          <button type="button" onClick={load} className="mt-3 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {t("retry")}
          </button>
        </div>
      ) : learners === null ? (
        <div className="mt-4 space-y-2" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-12 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : learners.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white px-4 py-5 text-center text-sm font-medium text-ink/65">{t("learnersEmpty")}</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink/45">
                <th className="px-3 py-2 font-semibold">{t("colLearner")}</th>
                <th className="px-3 py-2 font-semibold">{t("colCohort")}</th>
                <th className="px-3 py-2 font-semibold">{t("filterStatus")}</th>
                <th className="px-3 py-2 font-semibold">{t("colAttempts")}</th>
                <th className="px-3 py-2 font-semibold">{t("colSubmitted")}</th>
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
                  <td className="px-3 py-3 text-ink/65">{formatDateTime(learner.submitted_at) ?? "—"}</td>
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
    <div className="mt-4 rounded-3xl bg-mist p-4 sm:p-5">
      <h4 className="flex items-center gap-1.5 text-sm font-bold text-navy">
        <ClockIcon className="h-4 w-4" /> {t("cohortDeadlines")}
      </h4>
      <p className="mt-1 text-sm text-ink/60">{t("cohortDeadlinesHint")}</p>
      <p className="mt-1 text-sm text-ink/60">
        {t("dueLabel")}: {formatDateTime(assignment.due_at) ?? t("noDeadline")}
      </p>
      {assignment.cohorts.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white px-4 py-4 text-sm text-ink/65">{t("cohortsEmpty")}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {assignment.cohorts.map((cohort) => {
            const override = assignment.cohort_deadlines.find((item) => item.cohort_id === cohort.id);
            const errorId = `cohort-deadline-${assignment.id}-${cohort.id}-error`;
            return (
              <div key={cohort.id} className="rounded-2xl bg-white p-4">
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
                      className={`mt-2 w-full rounded-2xl bg-mist px-3 py-2.5 text-sm text-ink outline-none ring-navy/20 focus:ring-2 ${errors[cohort.id] ? inputErrorRing : ""}`}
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
  sortOrder: string;
  dueAt: string;
  latePolicy: LatePolicy;
  maxAttempts: string;
};

const emptyForm: FormState = {
  pathModuleId: "",
  title: "",
  instructions: "",
  required: true,
  sortOrder: "0",
  dueAt: "",
  latePolicy: "allow_late",
  maxAttempts: "",
};

export function InstructorAssignments({ canManageHint }: { canManageHint: boolean }) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const [assignments, setAssignments] = useState<InstructorAssignment[] | null>(null);
  const [payloadModules, setPayloadModules] = useState<Array<{ id: number; title: string; learning_path: { id: number; title: string } }>>([]);
  const [payloadCanManage, setPayloadCanManage] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState("");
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
    const map = new Map<number, { id: number; label: string }>();
    for (const module of payloadModules) {
      map.set(module.id, { id: module.id, label: `${module.title} · ${module.learning_path.title}` });
    }
    for (const assignment of assignments ?? []) {
      if (!map.has(assignment.module.id)) {
        map.set(assignment.module.id, {
          id: assignment.module.id,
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

  const grouped = useMemo(() => {
    const filtered = (assignments ?? []).filter(
      (assignment) =>
        (!courseId || String(assignment.module.learning_path.id) === courseId) &&
        (!status || assignment.status === status),
    );
    const map = new Map<string, InstructorAssignment[]>();
    for (const assignment of filtered) {
      const key = assignment.module.learning_path.title;
      map.set(key, [...(map.get(key) ?? []), assignment]);
    }
    return [...map.entries()];
  }, [assignments, courseId, status]);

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
      sortOrder: String(assignment.sort_order),
      dueAt: toLocalInputValue(assignment.due_at),
      latePolicy: assignment.late_policy,
      maxAttempts: assignment.max_attempts === null ? "" : String(assignment.max_attempts),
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
    if (!/^\d+$/.test(form.sortOrder.trim())) errors.sort_order = tv("assignmentSortOrderInvalid");
    if (form.dueAt && Number.isNaN(new Date(form.dueAt).getTime())) errors.due_at = tv("assignmentDueAtInvalid");
    if (form.maxAttempts.trim() && !/^[1-9]\d*$/.test(form.maxAttempts.trim())) {
      errors.max_attempts = tv("assignmentMaxAttemptsInvalid");
    }
    if (form.latePolicy !== "allow_late" && form.latePolicy !== "block_late") {
      errors.late_policy = tv("assignmentLatePolicyInvalid");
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
      sort_order: Number(form.sortOrder),
      due_at: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      late_policy: form.latePolicy,
      max_attempts: form.maxAttempts.trim() ? Number(form.maxAttempts) : null,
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
      if (fields.sort_order) mapped.sort_order = tv("assignmentSortOrderInvalid");
      if (fields.due_at) mapped.due_at = tv("assignmentDueAtInvalid");
      if (fields.max_attempts) mapped.max_attempts = tv("assignmentMaxAttemptsInvalid");
      if (fields.late_policy) mapped.late_policy = tv("assignmentLatePolicyInvalid");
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
    `mt-2 w-full rounded-2xl bg-mist px-3 py-2.5 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 ${fieldErrors[field] ? inputErrorRing : ""}`;

  return (
    <section className="rounded-[1.75rem] bg-white p-5 sm:p-6" aria-label={t("assignmentsTitle")}>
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

      {formTarget ? (
        <div className="mt-5 rounded-3xl bg-mist p-5">
          <h3 className="text-base font-bold text-ink">
            {formTarget === "new" ? t("assignmentFormCreateTitle") : t("assignmentFormEditTitle")}
          </h3>
          {modules.length === 0 ? (
            <div className="mt-3 rounded-2xl bg-white p-4">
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
                className={`${inputClass("title")} bg-white`}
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
                className={`${inputClass("instructions")} bg-white`}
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
                className={`${inputClass("due_at")} bg-white`}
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
                    { value: "block_late", label: t("latePolicyBlock") },
                  ]}
                />
              </div>
              <FieldError id="assignment-late-policy-error" message={fieldErrors.late_policy} />
            </div>
            <div>
              <label htmlFor="assignment-sort-order" className="text-sm font-semibold text-ink">{t("fieldSortOrder")}</label>
              <input
                id="assignment-sort-order"
                inputMode="numeric"
                value={form.sortOrder}
                onChange={(event) => {
                  setForm((current) => ({ ...current, sortOrder: event.target.value }));
                  setFieldErrors((current) => ({ ...current, sort_order: null }));
                }}
                aria-invalid={Boolean(fieldErrors.sort_order)}
                aria-describedby="assignment-sort-order-error"
                className={`${inputClass("sort_order")} bg-white`}
              />
              <FieldError id="assignment-sort-order-error" message={fieldErrors.sort_order} />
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
                className={`${inputClass("max_attempts")} bg-white`}
              />
              <p className="text-xs text-ink/55">{t("fieldMaxAttemptsHint")}</p>
              <FieldError id="assignment-max-attempts-error" message={fieldErrors.max_attempts} />
            </div>
            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-4">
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
              className="cursor-pointer rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-navy"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {loadError ? (
        <div className="mt-5 rounded-3xl bg-mist px-5 py-6 text-center">
          <p className="text-sm font-medium text-ink/70">{t("assignmentsLoadError")}</p>
          <button type="button" onClick={load} className="mt-3 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {t("retry")}
          </button>
        </div>
      ) : assignments === null ? (
        <AssignmentsSkeleton />
      ) : grouped.length === 0 ? (
        <p className="mt-5 rounded-3xl bg-mist px-5 py-6 text-center text-sm font-medium text-ink/65">{t("assignmentsEmpty")}</p>
      ) : (
        grouped.map(([courseTitle, items]) => (
          <div key={courseTitle} className="mt-6">
            <h3 className="text-sm font-bold uppercase tracking-wide text-ink/50">{courseTitle}</h3>
            <div className="mt-3 space-y-3">
              {items.map((assignment) => {
                const manage = assignment.can_manage ?? canManage;
                return (
                  <article key={assignment.id} className="rounded-3xl bg-mist p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-ink">{assignment.title}</span>
                          <AssignmentStatusBadge status={assignment.status} />
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${assignment.required ? "bg-navy/10 text-navy" : "bg-white text-ink/55"}`}>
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
                          <span>{assignment.late_policy === "block_late" ? t("latePolicyBlock") : t("latePolicyAllow")}</span>
                          <span>
                            {assignment.max_attempts === null
                              ? t("unlimitedAttempts")
                              : t("maxAttemptsLabel", { count: assignment.max_attempts })}
                          </span>
                        </p>
                        {assignment.instructions ? (
                          <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink/70">{assignment.instructions}</p>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setLearnersFor(learnersFor === assignment.id ? null : assignment.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy"
                      >
                        <UsersIcon className="h-4 w-4" />
                        {learnersFor === assignment.id ? t("hideLearners") : t("viewLearners")}
                      </button>
                      {manage ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(assignment)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy"
                          >
                            <PencilIcon className="h-4 w-4" /> {t("assignmentEdit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeadlinesFor(deadlinesFor === assignment.id ? null : assignment.id)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy"
                          >
                            <ClockIcon className="h-4 w-4" /> {t("cohortDeadlines")}
                          </button>
                          {assignment.status === "draft" ? (
                            <button type="button" onClick={() => transition(assignment, "publish")} className="cursor-pointer rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white">
                              {t("assignmentPublish")}
                            </button>
                          ) : null}
                          {assignment.status === "published" ? (
                            <button type="button" onClick={() => transition(assignment, "archive")} className="cursor-pointer rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy">
                              {t("assignmentArchive")}
                            </button>
                          ) : null}
                          {assignment.status === "archived" ? (
                            <button type="button" onClick={() => transition(assignment, "reopen")} className="cursor-pointer rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white">
                              {t("assignmentReopen")}
                            </button>
                          ) : null}
                          {assignment.submissions_count === 0 ? (
                            <button type="button" onClick={() => setDeleteTarget(assignment)} className="cursor-pointer rounded-full bg-white px-4 py-2 text-sm font-semibold text-red-700">
                              {t("assignmentDelete")}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-medium text-ink/50">
                              <FileIcon className="h-4 w-4" /> {t("assignmentDeleteBlocked")}
                            </span>
                          )}
                        </>
                      ) : null}
                    </div>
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
