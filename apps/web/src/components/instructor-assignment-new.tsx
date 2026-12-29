"use client";

/**
 * Bước 2: create-assignment page. Chapter, title, instructions and
 * deadline up front; everything else sits in a collapsed Advanced
 * section pre-filled with the approved defaults. Saving creates a
 * draft and opens its detail page. Organization admins are view-only.
 */
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fieldErrorsOf } from "@/lib/api-error";
import { fromInstructorLocalInput } from "@/lib/instructor-datetime";
import {
  FILE_TYPE_WHITELIST,
  SUBMISSION_MODES,
  createInstructorAssignment,
  fetchInstructorAssignments,
  type AssignmentInput,
  type InstructorAssignment,
  type InstructorModule,
  type LatePolicy,
  type SubmissionMode,
} from "@/lib/learning";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { ChevronDownIcon } from "./icons";
import { instructorCard } from "./instructor-assignments";
import {
  GradingConfigFields,
  emptyGradingConfig,
  gradingConfigPayload,
  validateGradingConfig,
} from "./grading-config-fields";
import { Select, btnOutline, btnPrimary } from "./ui";

const FILE_TYPE_GROUPS: Array<{ labelKey: string; types: string[] }> = [
  { labelKey: "fileGroupDocuments", types: ["pdf", "doc", "docx", "txt", "md"] },
  { labelKey: "fileGroupData", types: ["xls", "xlsx", "ppt", "pptx", "csv"] },
  { labelKey: "fileGroupMedia", types: ["png", "jpg", "jpeg", "webp"] },
  { labelKey: "fileGroupArchive", types: ["zip"] },
];

type ToastState = { title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null;

const inputClass =
  "w-full rounded-2xl border border-navy/15 bg-white px-4 py-2.5 text-sm text-ink outline-none placeholder:text-ink/45 focus:border-navy focus:ring-2 focus:ring-navy/20";

export function InstructorAssignmentNew() {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const router = useRouter();
  const [modules, setModules] = useState<InstructorModule[] | null>(null);
  const [existing, setExisting] = useState<InstructorAssignment[]>([]);
  const [canManage, setCanManage] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [form, setForm] = useState({
    pathModuleId: "",
    title: "",
    instructions: "",
    dueAt: "",
    required: true,
    latePolicy: "allow_late" as LatePolicy,
    maxAttempts: "",
    submissionModes: ["text", "file", "url"] as SubmissionMode[],
    allowedFileTypes: [...FILE_TYPE_WHITELIST] as string[],
    maxFileSizeMb: "10",
    maxFiles: "5",
    grading: emptyGradingConfig(),
  });

  const params = useMemo(
    () => (typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search)),
    [],
  );
  const backHref = `/me/instructor?section=assignments${params.get("course") ? `&course=${params.get("course")}` : ""}`;

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const data = await fetchInstructorAssignments();
      const loadedModules = data.modules ?? [];
      setModules(loadedModules);
      setExisting(data.assignments);
      setCanManage(data.can_manage ?? data.assignments.find((item) => item.can_manage !== undefined)?.can_manage ?? false);
      // Preselect the chapter the instructor came from (?module=), else
      // the first chapter of the filtered course (?course=), else first.
      const wantedModule = params.get("module");
      const wantedCourse = params.get("course");
      const preselected =
        loadedModules.find((module) => String(module.id) === wantedModule) ??
        loadedModules.find((module) => String(module.learning_path.id) === wantedCourse) ??
        loadedModules[0];
      if (preselected) {
        setForm((current) => (current.pathModuleId ? current : { ...current, pathModuleId: String(preselected.id) }));
      }
    } catch {
      setLoadError(true);
      setToast({ title: t("toastAssignmentsLoadFailedTitle"), message: t("toastAssignmentsLoadFailedMessage"), tone: "error" });
    }
  }, [params, t]);

  useEffect(() => {
    load();
  }, [load]);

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
    if (form.submissionModes.length === 0) errors.submission_modes = tv("chooseSubmissionMode");
    Object.assign(errors, validateGradingConfig(form.grading, tv));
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

  const ADVANCED_FIELDS = ["max_attempts", "submission_modes", "allowed_file_types", "max_file_size_mb", "max_files"];

  async function save() {
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (Object.keys(errors).some((field) => ADVANCED_FIELDS.includes(field))) setAdvancedOpen(true);
      setToast({ title: t("toastAssignmentFixTitle"), message: Object.values(errors)[0], tone: "warning" });
      return;
    }
    const input: AssignmentInput = {
      path_module_id: Number(form.pathModuleId),
      title: form.title.trim(),
      instructions: form.instructions.trim() || null,
      required: form.required,
      // New assignments append at the end of their chapter; ordering is
      // managed on the course page.
      sort_order:
        Math.max(0, ...existing.filter((item) => item.path_module_id === Number(form.pathModuleId)).map((item) => item.sort_order)) + 1,
      due_at: fromInstructorLocalInput(form.dueAt),
      late_policy: form.latePolicy,
      max_attempts: form.maxAttempts.trim() ? Number(form.maxAttempts) : null,
      submission_modes: form.submissionModes,
      allowed_file_types: form.allowedFileTypes,
      max_file_size_mb: Number(form.maxFileSizeMb) || 10,
      max_files: Number(form.maxFiles) || 5,
      ...gradingConfigPayload(form.grading),
    };
    setSaving(true);
    try {
      const created = await createInstructorAssignment(input);
      router.push(
        `/me/instructor/assignments/${created.id}?tab=content&from=${encodeURIComponent(backHref.split("?")[1] ?? "section=assignments")}`,
      );
    } catch (error) {
      const fields = fieldErrorsOf(error);
      const mapped: Record<string, string> = {};
      if (fields.path_module_id) mapped.path_module_id = tv("chooseAssignmentModule");
      if (fields.title) mapped.title = form.title.trim() ? tv("assignmentTitleTooLong") : tv("enterAssignmentTitle");
      if (fields.instructions) mapped.instructions = tv("assignmentInstructionsTooLong");
      if (fields.due_at) mapped.due_at = tv("assignmentDueAtInvalid");
      if (fields.max_attempts) mapped.max_attempts = tv("assignmentMaxAttemptsInvalid");
      const fieldKeys = Object.keys(fields);
      if (fieldKeys.some((key) => key.startsWith("submission_modes"))) mapped.submission_modes = tv("chooseSubmissionMode");
      if (fieldKeys.some((key) => key.startsWith("allowed_file_types"))) mapped.allowed_file_types = tv("chooseAllowedFileType");
      if (fields.max_file_size_mb) mapped.max_file_size_mb = tv("maxFileSizeMbInvalid");
      if (fields.max_files) mapped.max_files = tv("maxFilesInvalid");
      if (fields.passing_score) mapped.passing_score = tv("passingScoreInvalid");
      if (fieldKeys.some((key) => key === "rubric" || key.startsWith("rubric."))) {
        Object.assign(mapped, validateGradingConfig(form.grading, tv));
        if (!Object.keys(mapped).some((key) => key.startsWith("rubric"))) {
          mapped.rubric = tv("rubricSumInvalid", { sum: form.grading.rubric.reduce((sum, item) => sum + (Number(item.maxScore) || 0), 0) });
        }
      }
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
        if (Object.keys(mapped).some((field) => ADVANCED_FIELDS.includes(field))) setAdvancedOpen(true);
        setToast({ title: t("toastAssignmentFixTitle"), message: Object.values(mapped)[0], tone: "warning" });
      } else {
        setToast({ title: t("toastAssignmentSaveFailedTitle"), message: t("toastAssignmentSaveFailedMessage"), tone: "error" });
      }
      setSaving(false);
    }
  }

  const fieldClass = (field: string) => `mt-2 ${inputClass} ${fieldErrors[field] ? inputErrorRing : ""}`;

  return (
    <section aria-label={t("newAssignmentTitle")}>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <nav aria-label="breadcrumb" className="mt-4 text-sm text-ink/60">
        <Link href={backHref} className="cursor-pointer font-semibold text-navy underline-offset-4 hover:underline">
          {t("detailBreadcrumbAssignments")}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{t("assignmentCreate")}</span>
      </nav>

      <div className={`${instructorCard} mt-3 p-5 sm:p-6`}>
        <h2 className="text-xl font-bold text-ink">{t("newAssignmentTitle")}</h2>
        <p className="mt-1 text-sm text-ink/60">{t("newAssignmentSubtitle")}</p>

        {loadError ? (
          <div className="mt-5 rounded-2xl bg-mist px-5 py-6 text-center">
            <p className="text-sm font-medium text-ink/70">{t("assignmentsLoadError")}</p>
            <button type="button" onClick={load} className={`${btnPrimary} mt-3`}>
              {t("retry")}
            </button>
          </div>
        ) : modules === null || canManage === null ? (
          <div className="mt-5 space-y-3" aria-busy="true">
            {[0, 1, 2].map((index) => (
              <div key={index} className="h-12 animate-pulse rounded-2xl bg-mist" />
            ))}
          </div>
        ) : !canManage ? (
          <div className="mt-5">
            <p className="text-sm leading-6 text-ink/70">{t("workspaceViewOnlyNote")}</p>
            <Link href={backHref} className={`${btnOutline} mt-4`}>
              {t("detailBackToList")}
            </Link>
          </div>
        ) : modules.length === 0 ? (
          <div className="mt-5 rounded-2xl bg-mist p-4">
            <p className="text-sm font-semibold text-ink">{t("assignmentNoModules")}</p>
            <p className="mt-1 text-sm leading-6 text-ink/65">{t("assignmentNoModulesNote")}</p>
            <Link href={backHref} className={`${btnOutline} mt-4`}>
              {t("detailBackToList")}
            </Link>
          </div>
        ) : (
          <form
            noValidate
            className="mt-5 space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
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
                  options={modules.map((module) => ({
                    value: String(module.id),
                    label: `${module.title} · ${module.learning_path.title}`,
                  }))}
                />
              </div>
              <FieldError id="new-assignment-module-error" message={fieldErrors.path_module_id} />
            </div>
            <div>
              <label htmlFor="new-assignment-title" className="text-sm font-semibold text-ink">
                {t("fieldAssignmentTitle")}
              </label>
              <input
                id="new-assignment-title"
                value={form.title}
                onChange={(event) => {
                  setForm((current) => ({ ...current, title: event.target.value }));
                  setFieldErrors((current) => ({ ...current, title: null }));
                }}
                placeholder={t("detailFieldTitlePlaceholder")}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby="new-assignment-title-error"
                className={fieldClass("title")}
              />
              <FieldError id="new-assignment-title-error" message={fieldErrors.title} />
            </div>
            <div>
              <label htmlFor="new-assignment-instructions" className="text-sm font-semibold text-ink">
                {t("detailInstructions")}
              </label>
              <textarea
                id="new-assignment-instructions"
                value={form.instructions}
                rows={5}
                onChange={(event) => {
                  setForm((current) => ({ ...current, instructions: event.target.value }));
                  setFieldErrors((current) => ({ ...current, instructions: null }));
                }}
                placeholder={t("detailInstructionsPlaceholder")}
                aria-invalid={Boolean(fieldErrors.instructions)}
                aria-describedby="new-assignment-instructions-error"
                className={fieldClass("instructions")}
              />
              <FieldError id="new-assignment-instructions-error" message={fieldErrors.instructions} />
            </div>
            <div className="max-w-sm">
              <label htmlFor="new-assignment-due-at" className="text-sm font-semibold text-ink">
                {t("detailDueDefault")}
              </label>
              <input
                id="new-assignment-due-at"
                type="datetime-local"
                value={form.dueAt}
                onChange={(event) => {
                  setForm((current) => ({ ...current, dueAt: event.target.value }));
                  setFieldErrors((current) => ({ ...current, due_at: null }));
                }}
                aria-invalid={Boolean(fieldErrors.due_at)}
                aria-describedby="new-assignment-due-at-error"
                className={fieldClass("due_at")}
              />
              <p className="mt-1 text-xs text-ink/55">{t("detailDueDefaultHint")}</p>
              <FieldError id="new-assignment-due-at-error" message={fieldErrors.due_at} />
            </div>

            <GradingConfigFields
              value={form.grading}
              onChange={(grading) => setForm((current) => ({ ...current, grading }))}
              errors={fieldErrors}
              idPrefix="new-assignment"
            />

            <div className="rounded-3xl bg-mist p-4 sm:p-5">
              <button
                type="button"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((open) => !open)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
              >
                <span>
                  <span className="block text-sm font-bold text-navy">{t("newAssignmentAdvanced")}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-ink/60">{t("newAssignmentAdvancedHint")}</span>
                </span>
                <ChevronDownIcon className={`h-5 w-5 shrink-0 text-navy transition ${advancedOpen ? "rotate-180" : ""}`} />
              </button>
              {advancedOpen ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-4 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={form.required}
                      onChange={(event) => setForm((current) => ({ ...current, required: event.target.checked }))}
                      className="mt-0.5 h-4 w-4 accent-[#123b6d]"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-ink">{t("fieldRequired")}</span>
                      <span className="mt-0.5 block text-sm text-ink/60">{t("fieldRequiredHint")}</span>
                    </span>
                  </label>
                  <div>
                    <span className="text-sm font-semibold text-ink">{t("fieldLatePolicy")}</span>
                    <div className="mt-2">
                      <Select
                        value={form.latePolicy}
                        ariaLabel={t("fieldLatePolicy")}
                        onChange={(value) => setForm((current) => ({ ...current, latePolicy: value as LatePolicy }))}
                        options={[
                          { value: "allow_late", label: t("latePolicyAllow") },
                          { value: "lock_after_due", label: t("latePolicyBlock") },
                        ]}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="new-assignment-max-attempts" className="text-sm font-semibold text-ink">
                      {t("fieldMaxAttempts")}
                    </label>
                    <input
                      id="new-assignment-max-attempts"
                      inputMode="numeric"
                      value={form.maxAttempts}
                      onChange={(event) => {
                        setForm((current) => ({ ...current, maxAttempts: event.target.value }));
                        setFieldErrors((current) => ({ ...current, max_attempts: null }));
                      }}
                      aria-invalid={Boolean(fieldErrors.max_attempts)}
                      aria-describedby="new-assignment-max-attempts-error"
                      className={fieldClass("max_attempts")}
                    />
                    <p className="mt-1 text-xs text-ink/55">{t("fieldMaxAttemptsHint")}</p>
                    <FieldError id="new-assignment-max-attempts-error" message={fieldErrors.max_attempts} />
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
                            className={`flex cursor-pointer items-start gap-2.5 rounded-2xl p-3.5 ${checked ? "bg-white ring-1 ring-navy/40" : "bg-white/60"}`}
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
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#123b6d]"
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
                    <FieldError id="new-assignment-submission-modes-error" message={fieldErrors.submission_modes} />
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
                                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold uppercase transition ${active ? "bg-navy text-white" : "bg-white text-ink/50 hover:bg-navy/5"}`}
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
                                allowedFileTypes:
                                  current.allowedFileTypes.length === FILE_TYPE_WHITELIST.length ? [] : [...FILE_TYPE_WHITELIST],
                              }));
                              setFieldErrors((current) => ({ ...current, allowed_file_types: null }));
                            }}
                            className="cursor-pointer rounded-full bg-navy/10 px-3.5 py-1.5 text-xs font-bold text-navy hover:bg-navy/15"
                          >
                            {t("fileSelectAll")}
                          </button>
                        </div>
                        <FieldError id="new-assignment-allowed-file-types-error" message={fieldErrors.allowed_file_types} />
                      </div>
                      <div>
                        <label htmlFor="new-assignment-max-file-size" className="text-sm font-semibold text-ink">
                          {t("fieldMaxFileSizeMb")}
                        </label>
                        <input
                          id="new-assignment-max-file-size"
                          inputMode="decimal"
                          value={form.maxFileSizeMb}
                          onChange={(event) => {
                            setForm((current) => ({ ...current, maxFileSizeMb: event.target.value }));
                            setFieldErrors((current) => ({ ...current, max_file_size_mb: null }));
                          }}
                          aria-invalid={Boolean(fieldErrors.max_file_size_mb)}
                          aria-describedby="new-assignment-max-file-size-error"
                          className={fieldClass("max_file_size_mb")}
                        />
                        <p className="mt-1 text-xs text-ink/55">{t("fieldMaxFileSizeMbHint")}</p>
                        <FieldError id="new-assignment-max-file-size-error" message={fieldErrors.max_file_size_mb} />
                      </div>
                      <div>
                        <label htmlFor="new-assignment-max-files" className="text-sm font-semibold text-ink">
                          {t("fieldMaxFiles")}
                        </label>
                        <input
                          id="new-assignment-max-files"
                          inputMode="numeric"
                          value={form.maxFiles}
                          onChange={(event) => {
                            setForm((current) => ({ ...current, maxFiles: event.target.value }));
                            setFieldErrors((current) => ({ ...current, max_files: null }));
                          }}
                          aria-invalid={Boolean(fieldErrors.max_files)}
                          aria-describedby="new-assignment-max-files-error"
                          className={fieldClass("max_files")}
                        />
                        <p className="mt-1 text-xs text-ink/55">{t("fieldMaxFilesHint")}</p>
                        <FieldError id="new-assignment-max-files-error" message={fieldErrors.max_files} />
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={saving} className={btnPrimary}>
                {t("newAssignmentCreate")}
              </button>
              <Link href={backHref} className={btnOutline}>
                {t("cancel")}
              </Link>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
