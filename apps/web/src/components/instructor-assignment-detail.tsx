"use client";

/**
 * Bước 1: assignment detail page. One assignment, one URL, four tabs
 * (content / submissions / deadline / settings) recorded on the URL.
 * Each tab saves only its own fields. Bento cards carry no shadow;
 * only dropdown menus do (docs/UI_GUIDELINES.md).
 */
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError, fieldErrorsOf } from "@/lib/api-error";
import {
  formatInstructorDateTime,
  fromInstructorLocalInput,
  toInstructorLocalInput,
} from "@/lib/instructor-datetime";
import {
  FILE_TYPE_WHITELIST,
  SUBMISSION_MODES,
  assignmentFileTypes,
  assignmentMaxFileSizeMb,
  assignmentMaxFiles,
  assignmentModes,
  deleteInstructorAssignment,
  fetchInstructorAssignment,
  patchInstructorAssignment,
  setCohortDeadline,
  transitionInstructorAssignment,
  type InstructorAssignment,
  type InstructorModule,
  type LatePolicy,
  type SubmissionMode,
} from "@/lib/learning";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { AssignmentLearnersPanel, AssignmentStatusBadge } from "./instructor-assignments";
import { ClockIcon, FileIcon, SettingsIcon, UsersIcon } from "./icons";
import {
  GradingConfigFields,
  gradingConfigFromAssignment,
  gradingConfigPayload,
  validateGradingConfig,
  type GradingConfigForm,
} from "./grading-config-fields";
import { ConfirmDialog, Select, btnOutline, btnPrimary, useDismiss } from "./ui";

const TABS = ["content", "submissions", "deadline", "settings"] as const;
type Tab = (typeof TABS)[number];
type ToastState = { title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null;

const FILE_TYPE_GROUPS: Array<{ labelKey: string; types: string[] }> = [
  { labelKey: "fileGroupDocuments", types: ["pdf", "doc", "docx", "txt", "md"] },
  { labelKey: "fileGroupData", types: ["xls", "xlsx", "ppt", "pptx", "csv"] },
  { labelKey: "fileGroupMedia", types: ["png", "jpg", "jpeg", "webp"] },
  { labelKey: "fileGroupArchive", types: ["zip"] },
];

const card = "rounded-3xl bg-white p-5 sm:p-6";
const inputClass =
  "w-full rounded-2xl border border-navy/15 bg-white px-4 py-2.5 text-sm text-ink outline-none placeholder:text-ink/45 focus:border-navy focus:ring-2 focus:ring-navy/20 disabled:cursor-not-allowed disabled:bg-mist disabled:text-ink/55";

function tabFromLocation(): Tab {
  if (typeof window === "undefined") return "content";
  const tab = new URLSearchParams(window.location.search).get("tab");
  return (TABS as readonly string[]).includes(tab ?? "") ? (tab as Tab) : "content";
}

export function InstructorAssignmentDetail({ assignmentId }: { assignmentId: number }) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const locale = useLocale();
  const router = useRouter();
  const [assignment, setAssignment] = useState<InstructorAssignment | null>(null);
  const [modules, setModules] = useState<InstructorModule[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "notFound" | "error">("loading");
  const [tab, setTab] = useState<Tab>(() => tabFromLocation());
  const [toast, setToast] = useState<ToastState>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useDismiss(menuOpen, () => setMenuOpen(false));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  // Per-tab form state, seeded from the assignment; dirty = differs.
  const [content, setContent] = useState({ moduleId: "", title: "", instructions: "" });
  const [deadline, setDeadline] = useState({ dueAt: "", latePolicy: "allow_late" as LatePolicy });
  const [classDeadlines, setClassDeadlines] = useState<Record<number, string>>({});
  const [settings, setSettings] = useState({
    modes: [] as SubmissionMode[],
    fileTypes: [] as string[],
    maxFileSizeMb: "10",
    maxFiles: "5",
    maxAttempts: "",
    required: true,
    grading: gradingConfigFromAssignment(null) as GradingConfigForm,
  });
  const baseline = useRef("");

  const seedForms = useCallback((item: InstructorAssignment) => {
    const nextContent = {
      moduleId: String(item.path_module_id),
      title: item.title,
      instructions: item.instructions ?? "",
    };
    const nextDeadline = { dueAt: toInstructorLocalInput(item.due_at), latePolicy: item.late_policy };
    const nextClass: Record<number, string> = {};
    for (const cohort of item.cohorts) {
      nextClass[cohort.id] = toInstructorLocalInput(cohort.override_due_at);
    }
    const nextSettings = {
      modes: assignmentModes(item),
      fileTypes: assignmentFileTypes(item),
      maxFileSizeMb: String(assignmentMaxFileSizeMb(item)),
      maxFiles: String(assignmentMaxFiles(item)),
      maxAttempts: item.max_attempts === null ? "" : String(item.max_attempts),
      required: item.required,
      grading: gradingConfigFromAssignment(item),
    };
    setContent(nextContent);
    setDeadline(nextDeadline);
    setClassDeadlines(nextClass);
    setSettings(nextSettings);
    baseline.current = JSON.stringify({ nextContent, nextDeadline, nextClass, nextSettings });
  }, []);

  const dirty = useMemo(
    () =>
      loadState === "ready" &&
      baseline.current !== "" &&
      JSON.stringify({
        nextContent: content,
        nextDeadline: deadline,
        nextClass: classDeadlines,
        nextSettings: settings,
      }) !== baseline.current,
    [loadState, content, deadline, classDeadlines, settings],
  );
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const data = await fetchInstructorAssignment(assignmentId);
      setAssignment(data.assignment);
      setModules(data.modules);
      setCanManage(data.can_manage ?? data.assignment.can_manage ?? false);
      seedForms(data.assignment);
      setLoadState("ready");
    } catch (error) {
      setLoadState(error instanceof ApiError && error.status === 404 ? "notFound" : "error");
    }
  }, [assignmentId, seedForms]);

  useEffect(() => {
    load();
  }, [load]);

  // Unsaved warning: reload/close, in-app links, and Back.
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement).closest("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      if (!href.startsWith("/") || href === window.location.pathname + window.location.search) return;
      if (!window.confirm(t("detailUnsavedWarning"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    // Guard entry so Back can be intercepted once while dirty.
    window.history.pushState({ brewriseUnsavedGuard: true }, "", window.location.href);
    let leaving = false;
    const onPopState = () => {
      if (leaving) return;
      if (window.confirm(t("detailUnsavedWarning"))) {
        leaving = true;
        window.history.back();
      } else {
        window.history.pushState({ brewriseUnsavedGuard: true }, "", window.location.href);
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, [dirty, t]);

  function selectTab(next: Tab) {
    if (next === tab) return;
    if (dirtyRef.current && !window.confirm(t("detailUnsavedWarning"))) return;
    if (dirtyRef.current && assignment) seedForms(assignment);
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.pushState(null, "", url);
  }

  const fromQuery = useMemo(() => {
    if (typeof window === "undefined") return "section=assignments";
    return new URLSearchParams(window.location.search).get("from") ?? "section=assignments";
  }, []);
  const backHref = `/me/instructor?${fromQuery}`;

  function notifySaved() {
    setToast({ title: t("toastAssignmentUpdatedTitle"), message: t("toastAssignmentUpdatedMessage"), tone: "success" });
  }
  function notifyFailed() {
    setToast({ title: t("toastAssignmentSaveFailedTitle"), message: t("toastAssignmentSaveFailedMessage"), tone: "error" });
  }

  async function saveTab(fields: Record<string, unknown>) {
    if (!assignment) return;
    setSaving(true);
    setErrors({});
    try {
      const updated = await patchInstructorAssignment(assignment.id, fields as never);
      setAssignment(updated);
      seedForms(updated);
      notifySaved();
    } catch (error) {
      const apiFields = fieldErrorsOf(error);
      if (Object.keys(apiFields).length > 0) {
        setErrors(Object.fromEntries(Object.entries(apiFields).map(([key]) => [key, apiFields[key]])));
      }
      notifyFailed();
    } finally {
      setSaving(false);
    }
  }

  async function saveContent() {
    const next: Record<string, string | null> = {};
    if (!content.title.trim()) next.title = tv("enterAssignmentTitle");
    if (content.title.length > 255) next.title = tv("assignmentTitleTooLong");
    if (!content.moduleId) next.path_module_id = tv("chooseAssignmentModule");
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    await saveTab({
      path_module_id: Number(content.moduleId),
      title: content.title.trim(),
      instructions: content.instructions.trim() || null,
    });
  }

  async function saveDeadline() {
    if (deadline.dueAt && Number.isNaN(new Date(deadline.dueAt).getTime())) {
      setErrors({ due_at: tv("assignmentDueAtInvalid") });
      return;
    }
    await saveTab({ due_at: fromInstructorLocalInput(deadline.dueAt), late_policy: deadline.latePolicy });
  }

  async function saveSettings() {
    const next: Record<string, string | null> = {};
    if (settings.modes.length === 0) next.submission_modes = tv("chooseSubmissionMode");
    if (settings.modes.includes("file") && settings.fileTypes.length === 0) {
      next.allowed_file_types = tv("chooseAllowedFileType");
    }
    const size = Number(settings.maxFileSizeMb);
    if (!Number.isInteger(size) || size < 1 || size > 25) next.max_file_size_mb = tv("maxFileSizeMbInvalid");
    const files = Number(settings.maxFiles);
    if (!Number.isInteger(files) || files < 1 || files > 50) next.max_files = tv("maxFilesInvalid");
    if (settings.maxAttempts && (!Number.isInteger(Number(settings.maxAttempts)) || Number(settings.maxAttempts) < 1)) {
      next.max_attempts = tv("assignmentMaxAttemptsInvalid");
    }
    Object.assign(next, validateGradingConfig(settings.grading, tv));
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    await saveTab({
      submission_modes: settings.modes,
      allowed_file_types: settings.fileTypes,
      max_file_size_mb: size,
      max_files: files,
      max_attempts: settings.maxAttempts ? Number(settings.maxAttempts) : null,
      required: settings.required,
      ...gradingConfigPayload(settings.grading),
    });
  }

  async function saveClassDeadline(cohortId: number, clear: boolean) {
    if (!assignment) return;
    const raw = clear ? "" : (classDeadlines[cohortId] ?? "");
    if (raw && Number.isNaN(new Date(raw).getTime())) {
      setErrors((current) => ({ ...current, [`cohort_${cohortId}`]: t("detailClassDeadlineInvalid") }));
      return;
    }
    setSaving(true);
    try {
      const updated = await setCohortDeadline(assignment.id, cohortId, fromInstructorLocalInput(raw));
      setAssignment(updated);
      seedForms(updated);
      setToast(
        raw
          ? { title: t("toastClassDeadlineSavedTitle"), message: t("toastClassDeadlineSavedMessage"), tone: "success" }
          : { title: t("toastClassDeadlineClearedTitle"), message: t("toastClassDeadlineClearedMessage"), tone: "success" },
      );
    } catch {
      setToast({ title: t("toastClassDeadlineFailedTitle"), message: t("toastClassDeadlineFailedMessage"), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function transition(action: "publish" | "archive" | "reopen") {
    if (!assignment) return;
    setMenuOpen(false);
    try {
      const updated = await transitionInstructorAssignment(assignment.id, action);
      setAssignment(updated);
      seedForms(updated);
      setToast({
        title: t(
          action === "publish"
            ? "toastAssignmentPublishedTitle"
            : action === "archive"
              ? "toastAssignmentArchivedTitle"
              : "toastAssignmentReopenedTitle",
        ),
        message: t(
          action === "publish"
            ? "toastAssignmentPublishedMessage"
            : action === "archive"
              ? "toastAssignmentArchivedMessage"
              : "toastAssignmentReopenedMessage",
        ),
        tone: "success",
      });
    } catch {
      setToast({ title: t("toastAssignmentActionFailedTitle"), message: t("toastAssignmentActionFailedMessage"), tone: "error" });
    }
  }

  async function confirmDelete() {
    if (!assignment) return;
    setDeleteOpen(false);
    try {
      await deleteInstructorAssignment(assignment.id);
      router.push(backHref);
    } catch {
      setToast({ title: t("toastAssignmentDeleteFailedTitle"), message: t("toastAssignmentDeleteFailedMessage"), tone: "error" });
    }
  }

  if (loadState === "loading") {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-5 w-56 animate-pulse rounded-full bg-navy/10" />
        <div className={`${card} animate-pulse`}>
          <div className="h-7 w-2/5 rounded-full bg-navy/10" />
          <div className="mt-4 h-4 w-3/5 rounded-full bg-navy/10" />
        </div>
        <div className={`${card} animate-pulse`}>
          <div className="h-40 rounded-2xl bg-mist" />
        </div>
      </div>
    );
  }
  if (loadState === "notFound" || loadState === "error" || !assignment) {
    return (
      <div className={`${card} text-center`}>
        <h2 className="text-lg font-bold text-ink">
          {loadState === "notFound" ? t("detailNotFoundTitle") : t("detailLoadError")}
        </h2>
        {loadState === "notFound" ? <p className="mt-2 text-sm text-ink/65">{t("detailNotFoundMessage")}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {loadState === "error" ? (
            <button type="button" onClick={load} className={btnPrimary}>
              {t("retry")}
            </button>
          ) : null}
          <Link href={backHref} className={btnOutline}>
            {t("detailBackToList")}
          </Link>
        </div>
      </div>
    );
  }

  const locked = assignment.has_submissions ?? assignment.submissions_count > 0;
  const tabLabel: Record<Tab, string> = {
    content: t("detailTabContent"),
    submissions: t("detailTabSubmissions"),
    deadline: t("detailTabDeadline"),
    settings: t("detailTabSettings"),
  };
  const tabIcon: Record<Tab, ReactNode> = {
    content: <FileIcon className="h-4 w-4 shrink-0" />,
    submissions: <UsersIcon className="h-4 w-4 shrink-0" />,
    deadline: <ClockIcon className="h-4 w-4 shrink-0" />,
    settings: <SettingsIcon className="h-4 w-4 shrink-0" />,
  };

  return (
    <section aria-label={assignment.title}>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      <nav aria-label="breadcrumb" className="mt-4 text-sm text-ink/60">
        <Link href={backHref} className="cursor-pointer font-semibold text-navy underline-offset-4 hover:underline">
          {t("detailBreadcrumbAssignments")}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{assignment.module.title}</span>
      </nav>

      <div className={`${card} mt-3`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-ink">{assignment.title}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink/60">
              <AssignmentStatusBadge status={assignment.status} />
              <span>{assignment.module.learning_path.title}</span>
              {assignment.pending_count !== null && assignment.pending_count !== undefined && assignment.pending_count > 0 ? (
                <span className="rounded-full bg-navy/10 px-2.5 py-1 text-xs font-bold text-navy">
                  {t("detailPendingCount", { count: assignment.pending_count })}
                </span>
              ) : null}
              {dirty ? (
                <span className="rounded-full bg-amber-brand/20 px-2.5 py-1 text-xs font-bold text-amber-800">
                  {t("detailUnsavedBadge")}
                </span>
              ) : null}
            </p>
            {!canManage ? <p className="mt-2 text-sm text-ink/60">{t("detailViewOnly")}</p> : null}
          </div>
          {canManage ? (
            <div className="flex items-center gap-2">
              {assignment.status === "draft" ? (
                <button type="button" onClick={() => transition("publish")} className={btnPrimary}>
                  {t("assignmentPublish")}
                </button>
              ) : null}
              {assignment.status === "archived" ? (
                <button type="button" onClick={() => transition("reopen")} className={btnPrimary}>
                  {t("assignmentReopen")}
                </button>
              ) : null}
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={t("detailMoreActions")}
                  onClick={() => setMenuOpen((open) => !open)}
                  className="grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-mist text-lg font-bold text-navy hover:bg-navy/10"
                >
                  ⋯
                </button>
                {menuOpen ? (
                  <div role="menu" className="absolute right-0 top-12 z-50 w-72 rounded-3xl bg-white p-1.5 shadow-xl shadow-navy/10">
                    {assignment.status === "published" ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => transition("archive")}
                        className="w-full cursor-pointer rounded-2xl px-3 py-2.5 text-left text-sm font-semibold text-ink hover:bg-mist"
                      >
                        {t("assignmentArchive")}
                      </button>
                    ) : null}
                    {locked ? (
                      <p className="px-3 py-2.5 text-sm text-ink/55">{t("assignmentDeleteBlocked")}</p>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          setDeleteOpen(true);
                        }}
                        className="w-full cursor-pointer rounded-2xl px-3 py-2.5 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
                      >
                        {t("assignmentDelete")}
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div role="tablist" aria-label={assignment.title} className="mt-5 flex flex-wrap gap-1.5">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => selectTab(item)}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === item ? "bg-navy text-white" : "bg-mist text-navy hover:bg-navy/10"
              }`}
            >
              {tabIcon[item]}
              {tabLabel[item]}
            </button>
          ))}
        </div>
      </div>

      <div className={`${card} mt-4`}>
        {tab === "submissions" ? <AssignmentLearnersPanel assignment={assignment} detail /> : null}

        {tab === "content" ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              saveContent();
            }}
            className="space-y-5"
          >
            <div>
              <span className="text-sm font-semibold text-ink">{t("detailChapter")}</span>
              <div className="mt-2">
                {locked || !canManage ? (
                  <p className="rounded-2xl bg-mist px-4 py-2.5 text-sm font-semibold text-ink/70">
                    {assignment.module.title} · {assignment.module.learning_path.title}
                  </p>
                ) : (
                  <Select
                    value={content.moduleId}
                    ariaLabel={t("detailChapter")}
                    onChange={(value) => setContent((current) => ({ ...current, moduleId: value }))}
                    options={modules.map((module) => ({
                      value: String(module.id),
                      label: `${module.title} · ${module.learning_path.title}`,
                    }))}
                  />
                )}
              </div>
              {locked ? <p className="mt-1.5 text-xs text-ink/55">{t("detailChapterLocked")}</p> : null}
              <FieldError id="detail-module-error" message={errors.path_module_id} />
            </div>
            <div>
              <label htmlFor="detail-title" className="text-sm font-semibold text-ink">
                {t("fieldAssignmentTitle")}
              </label>
              <input
                id="detail-title"
                value={content.title}
                disabled={!canManage}
                onChange={(event) => setContent((current) => ({ ...current, title: event.target.value }))}
                placeholder={t("detailFieldTitlePlaceholder")}
                aria-invalid={Boolean(errors.title)}
                aria-describedby="detail-title-error"
                className={`mt-2 ${inputClass} ${errors.title ? inputErrorRing : ""}`}
              />
              <FieldError id="detail-title-error" message={errors.title} />
            </div>
            <div>
              <label htmlFor="detail-instructions" className="text-sm font-semibold text-ink">
                {t("detailInstructions")}
              </label>
              <textarea
                id="detail-instructions"
                value={content.instructions}
                disabled={!canManage}
                rows={6}
                onChange={(event) => setContent((current) => ({ ...current, instructions: event.target.value }))}
                placeholder={t("detailInstructionsPlaceholder")}
                className={`mt-2 ${inputClass}`}
              />
              <FieldError id="detail-instructions-error" message={errors.instructions} />
            </div>
            {canManage ? (
              <button type="submit" disabled={saving} className={btnPrimary}>
                {t("detailSaveTab")}
              </button>
            ) : null}
          </form>
        ) : null}

        {tab === "deadline" ? (
          <div className="space-y-6">
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                saveDeadline();
              }}
              className="grid gap-5 sm:grid-cols-2"
            >
              <div>
                <label htmlFor="detail-due-at" className="text-sm font-semibold text-ink">
                  {t("detailDueDefault")}
                </label>
                <input
                  id="detail-due-at"
                  type="datetime-local"
                  value={deadline.dueAt}
                  disabled={!canManage}
                  onChange={(event) => setDeadline((current) => ({ ...current, dueAt: event.target.value }))}
                  aria-invalid={Boolean(errors.due_at)}
                  aria-describedby="detail-due-error"
                  className={`mt-2 ${inputClass} ${errors.due_at ? inputErrorRing : ""}`}
                />
                <FieldError id="detail-due-error" message={errors.due_at} />
                <p className="text-xs text-ink/55">{t("detailDueDefaultHint")}</p>
                <p className="mt-1 text-xs text-ink/55">
                  {t("dueLabel")}: {formatInstructorDateTime(assignment.due_at, locale) ?? t("noDeadline")}
                </p>
              </div>
              <div>
                <span className="text-sm font-semibold text-ink">{t("detailLatePolicy")}</span>
                <div className="mt-2">
                  {canManage ? (
                    <Select
                      value={deadline.latePolicy}
                      ariaLabel={t("detailLatePolicy")}
                      onChange={(value) => setDeadline((current) => ({ ...current, latePolicy: value as LatePolicy }))}
                      options={[
                        { value: "allow_late", label: t("latePolicyAllow") },
                        { value: "lock_after_due", label: t("latePolicyBlock") },
                      ]}
                    />
                  ) : (
                    <p className="rounded-2xl bg-mist px-4 py-2.5 text-sm font-semibold text-ink/70">
                      {assignment.late_policy === "lock_after_due" ? t("latePolicyBlock") : t("latePolicyAllow")}
                    </p>
                  )}
                </div>
              </div>
              {canManage ? (
                <div className="sm:col-span-2">
                  <button type="submit" disabled={saving} className={btnPrimary}>
                    {t("detailSaveTab")}
                  </button>
                </div>
              ) : null}
            </form>

            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-navy">
                <ClockIcon className="h-4 w-4" /> {t("detailClassDeadlines")}
              </h3>
              <p className="mt-1 text-sm text-ink/60">{t("detailClassDeadlinesHint")}</p>
              {assignment.cohorts.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-mist px-4 py-4 text-sm text-ink/65">{t("detailClassesEmpty")}</p>
              ) : (
                <div className="mt-2 divide-y divide-navy/5">
                  {assignment.cohorts.map((cohort) => (
                    <div key={cohort.id} className="py-3">
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="min-w-52 flex-1">
                          <label htmlFor={`detail-class-${cohort.id}`} className="text-sm font-semibold text-ink">
                            {cohort.name}
                          </label>
                          <span className="block text-xs text-ink/50">
                            {cohort.override_due_at
                              ? formatInstructorDateTime(cohort.override_due_at, locale)
                              : t("detailClassDefault")}
                          </span>
                          <input
                            id={`detail-class-${cohort.id}`}
                            type="datetime-local"
                            value={classDeadlines[cohort.id] ?? ""}
                            disabled={!canManage}
                            onChange={(event) =>
                              setClassDeadlines((current) => ({ ...current, [cohort.id]: event.target.value }))
                            }
                            aria-invalid={Boolean(errors[`cohort_${cohort.id}`])}
                            aria-describedby={`detail-class-${cohort.id}-error`}
                            className={`mt-2 ${inputClass} ${errors[`cohort_${cohort.id}`] ? inputErrorRing : ""}`}
                          />
                          <FieldError id={`detail-class-${cohort.id}-error`} message={errors[`cohort_${cohort.id}`]} />
                        </div>
                        {canManage ? (
                          <div className="flex gap-2 pb-6">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => saveClassDeadline(cohort.id, false)}
                              className={btnOutline}
                            >
                              {t("detailSaveClassDeadline")}
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => saveClassDeadline(cohort.id, true)}
                              className={btnOutline}
                            >
                              {t("detailClearClassDeadline")}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === "settings" ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              saveSettings();
            }}
            className="space-y-6"
          >
            <fieldset disabled={!canManage}>
              <legend className="text-sm font-semibold text-ink">{t("fieldSubmissionModes")}</legend>
              <p className="mt-1 text-xs text-ink/55">{t("fieldSubmissionModesHint")}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {SUBMISSION_MODES.map((mode) => {
                  const checked = settings.modes.includes(mode);
                  return (
                    <label
                      key={mode}
                      className={`cursor-pointer rounded-2xl px-4 py-3 ${checked ? "bg-navy/10" : "bg-mist"}`}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) =>
                            setSettings((current) => ({
                              ...current,
                              modes: event.target.checked
                                ? [...current.modes, mode]
                                : current.modes.filter((item) => item !== mode),
                            }))
                          }
                          className="h-4 w-4 accent-[#123B6D]"
                        />
                        {mode === "text" ? t("submissionModeText") : mode === "file" ? t("submissionModeFile") : t("submissionModeUrl")}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-ink/55">
                        {mode === "text" ? t("submissionModeTextHint") : mode === "file" ? t("submissionModeFileHint") : t("submissionModeUrlHint")}
                      </span>
                    </label>
                  );
                })}
              </div>
              <FieldError id="detail-modes-error" message={errors.submission_modes} />
            </fieldset>

            <fieldset disabled={!canManage}>
              <legend className="text-sm font-semibold text-ink">{t("fieldAllowedFileTypes")}</legend>
              <p className="mt-1 text-xs text-ink/55">{t("fieldAllowedFileTypesHint")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {FILE_TYPE_GROUPS.map((group) => {
                  const all = group.types.every((type) => settings.fileTypes.includes(type));
                  return (
                    <button
                      key={group.labelKey}
                      type="button"
                      aria-pressed={all}
                      onClick={() =>
                        setSettings((current) => ({
                          ...current,
                          fileTypes: all
                            ? current.fileTypes.filter((type) => !group.types.includes(type))
                            : [...new Set([...current.fileTypes, ...group.types])],
                        }))
                      }
                      className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold ${
                        all ? "bg-navy text-white" : "bg-mist text-navy hover:bg-navy/10"
                      }`}
                    >
                      {t(group.labelKey)}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSettings((current) => ({ ...current, fileTypes: [...FILE_TYPE_WHITELIST] }))}
                  className="min-h-11 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                >
                  {t("fileSelectAll")}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {FILE_TYPE_WHITELIST.map((type) => {
                  const checked = settings.fileTypes.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={checked}
                      onClick={() =>
                        setSettings((current) => ({
                          ...current,
                          fileTypes: checked
                            ? current.fileTypes.filter((item) => item !== type)
                            : [...current.fileTypes, type],
                        }))
                      }
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold uppercase ${
                        checked ? "bg-navy text-white" : "bg-mist text-ink/55 hover:bg-navy/10"
                      }`}
                    >
                      {type}
                    </button>
                  );
                })}
              </div>
              <FieldError id="detail-filetypes-error" message={errors.allowed_file_types} />
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label htmlFor="detail-max-size" className="text-sm font-semibold text-ink">
                  {t("fieldMaxFileSizeMb")}
                </label>
                <input
                  id="detail-max-size"
                  type="number"
                  min={1}
                  max={25}
                  value={settings.maxFileSizeMb}
                  disabled={!canManage}
                  onChange={(event) => setSettings((current) => ({ ...current, maxFileSizeMb: event.target.value }))}
                  aria-invalid={Boolean(errors.max_file_size_mb)}
                  aria-describedby="detail-max-size-error"
                  className={`mt-2 ${inputClass} ${errors.max_file_size_mb ? inputErrorRing : ""}`}
                />
                <FieldError id="detail-max-size-error" message={errors.max_file_size_mb} />
                <p className="text-xs text-ink/55">{t("fieldMaxFileSizeMbHint")}</p>
              </div>
              <div>
                <label htmlFor="detail-max-files" className="text-sm font-semibold text-ink">
                  {t("fieldMaxFiles")}
                </label>
                <input
                  id="detail-max-files"
                  type="number"
                  min={1}
                  max={50}
                  value={settings.maxFiles}
                  disabled={!canManage}
                  onChange={(event) => setSettings((current) => ({ ...current, maxFiles: event.target.value }))}
                  aria-invalid={Boolean(errors.max_files)}
                  aria-describedby="detail-max-files-error"
                  className={`mt-2 ${inputClass} ${errors.max_files ? inputErrorRing : ""}`}
                />
                <FieldError id="detail-max-files-error" message={errors.max_files} />
                <p className="text-xs text-ink/55">{t("fieldMaxFilesHint")}</p>
              </div>
              <div>
                <label htmlFor="detail-max-attempts" className="text-sm font-semibold text-ink">
                  {t("fieldMaxAttempts")}
                </label>
                <input
                  id="detail-max-attempts"
                  type="number"
                  min={1}
                  value={settings.maxAttempts}
                  disabled={!canManage}
                  onChange={(event) => setSettings((current) => ({ ...current, maxAttempts: event.target.value }))}
                  aria-invalid={Boolean(errors.max_attempts)}
                  aria-describedby="detail-max-attempts-error"
                  className={`mt-2 ${inputClass} ${errors.max_attempts ? inputErrorRing : ""}`}
                />
                <FieldError id="detail-max-attempts-error" message={errors.max_attempts} />
                <p className="text-xs text-ink/55">{t("fieldMaxAttemptsHint")}</p>
              </div>
            </div>

            <GradingConfigFields
              value={settings.grading}
              onChange={(grading) => setSettings((current) => ({ ...current, grading }))}
              errors={errors}
              disabled={!canManage}
              idPrefix="detail"
            />

            <div>
              <label className={`flex items-start gap-3 ${locked || !canManage ? "" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  checked={settings.required}
                  disabled={locked || !canManage}
                  onChange={(event) => setSettings((current) => ({ ...current, required: event.target.checked }))}
                  className="mt-0.5 h-4 w-4 accent-[#123B6D]"
                />
                <span>
                  <span className="block text-sm font-semibold text-ink">{t("detailSettingsRequired")}</span>
                  <span className="block text-sm text-ink/60">{t("detailSettingsRequiredHint")}</span>
                  {locked ? <span className="mt-1 block text-xs text-ink/55">{t("detailRequiredLocked")}</span> : null}
                </span>
              </label>
              <FieldError id="detail-required-error" message={errors.required} />
            </div>

            {canManage ? (
              <button type="submit" disabled={saving} className={btnPrimary}>
                {t("detailSaveTab")}
              </button>
            ) : null}
          </form>
        ) : null}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={t("assignmentDeleteConfirmTitle")}
        confirmLabel={t("assignmentDelete")}
        cancelLabel={t("cancel")}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      >
        {t("assignmentDeleteConfirmMessage", { title: assignment.title })}
      </ConfirmDialog>
    </section>
  );
}
