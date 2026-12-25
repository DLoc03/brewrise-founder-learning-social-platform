"use client";

/**
 * Learner submission form (A2): rich text / files / links per the
 * assignment's modes, with a 1s-debounced autosaved draft that restores on
 * open and never counts as an attempt. Files upload onto the draft as they
 * are picked (so a restored draft keeps them); a file whose draft upload
 * fails stays local and travels in the multipart submit instead. Editor
 * images go through the same draft-attachment endpoint and count as files.
 */

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, fieldErrorsOf } from "@/lib/api-error";
import {
  assignmentFileTypes,
  assignmentMaxFileSizeMb,
  assignmentMaxFiles,
  assignmentModes,
  attachmentDownloadUrl,
  deleteDraftAttachment,
  deleteSubmissionDraft,
  fetchSubmissionDraft,
  fileExtension,
  formatFileSize,
  saveSubmissionDraft,
  submitAssignment,
  uploadDraftAttachment,
  type Assignment,
  type Submission,
  type SubmissionAttachment,
  type SubmissionDraft,
  type SubmissionLink,
} from "@/lib/learning";
import { blocksOf, blocksToPlainText, imageAttachmentIds, type RichBlock } from "@/lib/rich-text";
import { FieldError, inputErrorRing } from "./feedback";
import { FileIcon, PlusIcon, SendIcon } from "./icons";
import { RichTextEditor, type EditorImageUpload } from "./rich-text";
import { ConfirmDialog } from "./ui";

export type SubmissionToast = {
  title: string;
  message: string;
  tone: "success" | "error" | "warning" | "info";
};

type DraftStatus =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "error" }
  | { kind: "conflict" };

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  );
}

export function SubmissionForm({
  enrollmentId,
  assignment,
  latest,
  enrollmentDraft,
  isResubmit,
  notify,
  onSubmitted,
  onCancel,
}: {
  enrollmentId: number;
  assignment: Assignment;
  latest: Submission | null;
  /** Draft from the enrollment payload, used if the draft GET fails. */
  enrollmentDraft: SubmissionDraft | null;
  isResubmit: boolean;
  notify: (toast: SubmissionToast) => void;
  onSubmitted: () => Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const modes = useMemo(() => assignmentModes(assignment), [assignment]);
  const allowedTypes = useMemo(() => assignmentFileTypes(assignment), [assignment]);
  const maxFileSizeMb = assignmentMaxFileSizeMb(assignment);
  const maxFiles = assignmentMaxFiles(assignment);
  const imageTypes = allowedTypes.filter((type) => IMAGE_EXTENSIONS.includes(type));

  const [loaded, setLoaded] = useState(false);
  const [blocks, setBlocks] = useState<RichBlock[]>([]);
  const [seedKey, setSeedKey] = useState(`empty-${assignment.id}`);
  const [links, setLinks] = useState<SubmissionLink[]>([{ url: "", title: "" }]);
  const [draftAttachments, setDraftAttachments] = useState<SubmissionAttachment[]>([]);
  const [localFiles, setLocalFiles] = useState<File[]>([]);
  const [textError, setTextError] = useState<string | null>(null);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [linkErrors, setLinkErrors] = useState<Array<string | null>>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<DraftStatus>({ kind: "idle" });
  const [restored, setRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  const versionRef = useRef<number | undefined>(undefined);
  const editedRef = useRef(false);
  const conflictRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const saveInFlightRef = useRef<Promise<void> | null>(null);
  const savePendingRef = useRef(false);
  const stateRef = useRef({ blocks, links });
  stateRef.current = { blocks, links };
  /** Attachment ids that live inside the text as images, not in the file list. */
  const imageIdsRef = useRef<Set<number>>(new Set());
  const previewUrlsRef = useRef<string[]>([]);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const plainText = blocksToPlainText(blocks);
  const referencedImageIds = imageAttachmentIds(blocks);
  const listedDraftFiles = draftAttachments.filter((item) => !imageIdsRef.current.has(item.id));
  const totalFiles = referencedImageIds.length + listedDraftFiles.length + localFiles.length;
  const cleanedLinks = links
    .map((link) => ({ url: link.url.trim(), title: link.title?.trim() || null }))
    .filter((link) => link.url);

  const modeLabel = useCallback(
    (mode: string) =>
      mode === "text" ? t("submissionModeText") : mode === "file" ? t("submissionModeFile") : t("submissionModeUrl"),
    [t],
  );

  // Restore the draft on open; a revision request without a draft starts
  // from the previous attempt so the learner edits instead of retyping.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let draft: SubmissionDraft | null = null;
      try {
        draft = await fetchSubmissionDraft(enrollmentId, assignment.id);
      } catch {
        draft = enrollmentDraft;
      }
      if (cancelled) return;
      const draftBlocks = draft ? blocksOf(draft) : [];
      const draftHasContent =
        draftBlocks.length > 0 ||
        (draft?.links ?? []).some((link) => link.url?.trim()) ||
        (draft?.attachments ?? []).length > 0;
      if (draft && draftHasContent) {
        setBlocks(draftBlocks);
        setLinks(
          (draft.links ?? []).length > 0
            ? (draft.links ?? []).map((link) => ({ url: link.url, title: link.title ?? "" }))
            : [{ url: "", title: "" }],
        );
        setDraftAttachments(draft.attachments ?? []);
        imageIdsRef.current = new Set(imageAttachmentIds(draftBlocks));
        versionRef.current = draft.version;
        setRestored(true);
        setDraftStatus({
          kind: "saved",
          at: draft.updated_at ? new Date(draft.updated_at) : new Date(),
        });
        setSeedKey(`draft-${assignment.id}-${draft.version ?? draft.updated_at ?? "restored"}`);
      } else if (latest?.status === "revision_requested") {
        const previousBlocks = blocksOf(latest);
        setBlocks(previousBlocks);
        setLinks(
          (latest.links ?? []).length > 0
            ? (latest.links ?? []).map((link) => ({ url: link.url, title: link.title ?? "" }))
            : [{ url: "", title: "" }],
        );
        setSeedKey(`latest-${latest.id}`);
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
    // Mount-only: the page keys this form by assignment id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      for (const url of previewUrls) URL.revokeObjectURL(url);
    };
  }, []);

  const saveDraftNow = useCallback(async (): Promise<void> => {
    if (conflictRef.current) return;
    if (saveInFlightRef.current) {
      savePendingRef.current = true;
      await saveInFlightRef.current;
      if (savePendingRef.current) {
        savePendingRef.current = false;
        await saveDraftNow();
      }
      return;
    }
    const run = (async () => {
      setDraftStatus({ kind: "saving" });
      try {
        const current = stateRef.current;
        const saved = await saveSubmissionDraft(enrollmentId, assignment.id, {
          content: blocksToPlainText(current.blocks),
          contentFormat: modes.includes("text") ? "rich" : "plain",
          contentBlocks: modes.includes("text") ? current.blocks : [],
          links: current.links
            .map((link) => ({ url: link.url.trim(), title: link.title?.trim() || null }))
            .filter((link) => link.url),
          version: versionRef.current,
        });
        if (saved?.version !== undefined) versionRef.current = saved.version;
        setDraftStatus({ kind: "saved", at: new Date() });
      } catch (error) {
        if (error instanceof ApiError && (error.status === 409 || error.status === 412)) {
          conflictRef.current = true;
          setDraftStatus({ kind: "conflict" });
          notifyRef.current({
            title: t("toastDraftConflictTitle"),
            message: t("toastDraftConflictMessage"),
            tone: "warning",
          });
        } else {
          setDraftStatus({ kind: "error" });
        }
      }
    })();
    saveInFlightRef.current = run;
    try {
      await run;
    } finally {
      if (saveInFlightRef.current === run) saveInFlightRef.current = null;
    }
  }, [assignment.id, enrollmentId, modes, t]);

  // Autosave ~1s after the learner stops typing/editing links.
  useEffect(() => {
    if (!loaded || !editedRef.current || conflictRef.current) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void saveDraftNow();
    }, 1000);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [blocks, links, loaded, saveDraftNow]);

  function validateFile(file: File, currentCount: number): string | null {
    const extension = fileExtension(file.name);
    if (!allowedTypes.includes(extension)) {
      return tv("submissionFileTypeNotAllowed", { name: file.name, types: allowedTypes.join(", ") });
    }
    if (file.size > maxFileSizeMb * 1024 * 1024) {
      return tv("submissionFileTooLarge", { name: file.name, size: maxFileSizeMb });
    }
    if (currentCount >= maxFiles) {
      return tv("submissionTooManyFiles", { count: maxFiles });
    }
    return null;
  }

  async function onPickFiles(picked: FileList | null) {
    if (!picked || picked.length === 0) return;
    const files = Array.from(picked);
    let count = totalFiles;
    const accepted: File[] = [];
    let firstError: string | null = null;
    for (const file of files) {
      const error = validateFile(file, count);
      if (error) {
        firstError = firstError ?? error;
      } else {
        accepted.push(file);
        count += 1;
      }
    }
    setFilesError(firstError);
    if (firstError) {
      notify({ title: t("toastSubmissionFixTitle"), message: firstError, tone: "warning" });
    }
    if (accepted.length === 0) return;
    setFormError(null);
    setUploadingFiles(true);
    // Make sure a draft row exists before attaching files to it.
    await saveDraftNow();
    for (const file of accepted) {
      try {
        const attachment = await uploadDraftAttachment(enrollmentId, assignment.id, file);
        setDraftAttachments((current) => [...current, attachment]);
      } catch {
        // Keep the file on this device; it uploads with the submit instead.
        setLocalFiles((current) => [...current, file]);
        notify({
          title: t("toastFileUploadDeferredTitle"),
          message: t("toastFileUploadDeferredMessage", { name: file.name }),
          tone: "warning",
        });
      }
    }
    setUploadingFiles(false);
  }

  async function onUploadImage(file: File): Promise<EditorImageUpload> {
    const extension = fileExtension(file.name);
    const fail = (message: string): never => {
      notify({ title: t("toastSubmissionFixTitle"), message, tone: "warning" });
      throw new Error(message);
    };
    if (!imageTypes.includes(extension)) {
      fail(tv("submissionImageTypeNotAllowed", { name: file.name, types: imageTypes.join(", ") }));
    }
    if (file.size > maxFileSizeMb * 1024 * 1024) {
      fail(tv("submissionFileTooLarge", { name: file.name, size: maxFileSizeMb }));
    }
    if (totalFiles >= maxFiles) {
      fail(tv("submissionTooManyFiles", { count: maxFiles }));
    }
    await saveDraftNow();
    try {
      const attachment = await uploadDraftAttachment(enrollmentId, assignment.id, file);
      imageIdsRef.current.add(attachment.id);
      setDraftAttachments((current) => [...current, attachment]);
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      return { attachmentId: attachment.id, alt: attachment.original_name || file.name, previewUrl };
    } catch (error) {
      notify({
        title: t("toastImageUploadFailedTitle"),
        message: t("toastImageUploadFailedMessage"),
        tone: "error",
      });
      throw error;
    }
  }

  function removeDraftFile(attachment: SubmissionAttachment) {
    setDraftAttachments((current) => current.filter((item) => item.id !== attachment.id));
    setFilesError(null);
    // The file is excluded from the submit either way; a failed delete only
    // leaves an orphan draft attachment for server cleanup.
    void deleteDraftAttachment(enrollmentId, assignment.id, attachment.id).catch(() => undefined);
  }

  function validateLinks(): Array<string | null> {
    return links.map((link) => {
      const raw = link.url.trim();
      if (!raw) return null;
      let url: URL;
      try {
        url = new URL(raw);
      } catch {
        return tv("submissionLinkInvalid");
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return tv("submissionLinkInvalid");
      if (isLocalHost(url.hostname)) return tv("submissionLinkLocalBlocked");
      return null;
    });
  }

  async function onSubmit() {
    const textPresent = modes.includes("text") && plainText.trim().length > 0;
    const filesPresent = modes.includes("file") && totalFiles > 0;
    const linksPresent = modes.includes("url") && cleanedLinks.length > 0;
    const nextLinkErrors = validateLinks();
    let nextTextError: string | null = null;
    let nextFilesError: string | null = null;
    let nextFormError: string | null = null;

    if (!textPresent && !filesPresent && !linksPresent) {
      if (modes.length === 1 && modes[0] === "file") nextFilesError = tv("submissionFileRequired");
      else if (modes.length === 1 && modes[0] === "url") nextLinkErrors[0] = tv("submissionLinkRequired");
      else if (modes.length === 1 && modes[0] === "text") nextTextError = tv("enterSubmissionContent");
      else nextFormError = tv("submissionEmpty", { modes: modes.map(modeLabel).join(", ") });
    } else if (textPresent && plainText.trim().length < 10 && !filesPresent && !linksPresent) {
      nextTextError = tv("submissionContentMinLength");
    }
    if (totalFiles > maxFiles) nextFilesError = tv("submissionTooManyFiles", { count: maxFiles });

    setTextError(nextTextError);
    setFilesError(nextFilesError);
    setLinkErrors(nextLinkErrors);
    setFormError(nextFormError);
    const firstError =
      nextTextError ?? nextFilesError ?? nextLinkErrors.find(Boolean) ?? nextFormError;
    if (firstError) {
      notify({ title: t("toastSubmissionFixTitle"), message: firstError, tone: "warning" });
      return;
    }

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    if (saveInFlightRef.current) await saveInFlightRef.current;
    setSubmitting(true);
    try {
      await submitAssignment(enrollmentId, assignment.id, {
        content: modes.includes("text") ? plainText : "",
        contentFormat: modes.includes("text") ? "rich" : "plain",
        contentBlocks: modes.includes("text") ? blocks : [],
        links: modes.includes("url") ? cleanedLinks : [],
        files: modes.includes("file") ? localFiles : [],
        draftAttachmentIds: modes.includes("file")
          ? [...referencedImageIds, ...listedDraftFiles.map((item) => item.id)]
          : [],
      });
      notify(
        isResubmit
          ? { title: t("toastResubmittedTitle"), message: t("toastResubmittedMessage"), tone: "success" }
          : { title: t("toastSubmittedTitle"), message: t("submitted"), tone: "success" },
      );
      await onSubmitted();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      const keys = Object.keys(fields);
      let message: string | null = null;
      if (fields.content || fields.content_blocks) {
        message = plainText.trim() ? tv("submissionContentMinLength") : tv("enterSubmissionContent");
        setTextError(message);
      } else if (keys.some((key) => key.startsWith("files") || key.startsWith("draft_attachment_ids"))) {
        message = tv("submissionFilesRejected");
        setFilesError(message);
      } else if (keys.some((key) => key.startsWith("links"))) {
        message = tv("submissionLinkInvalid");
        setLinkErrors(links.map((_, index) => (index === 0 ? message : null)));
      }
      if (message) {
        notify({ title: t("toastSubmissionFixTitle"), message, tone: "warning" });
      } else {
        notify({
          title: t("toastSubmissionFailedTitle"),
          message: t("toastSubmissionFailedMessage"),
          tone: "error",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function discardDraft() {
    setDiscardOpen(false);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    try {
      await deleteSubmissionDraft(enrollmentId, assignment.id);
      editedRef.current = false;
      conflictRef.current = false;
      versionRef.current = undefined;
      imageIdsRef.current = new Set();
      setBlocks([]);
      setLinks([{ url: "", title: "" }]);
      setDraftAttachments([]);
      setLocalFiles([]);
      setTextError(null);
      setFilesError(null);
      setLinkErrors([]);
      setFormError(null);
      setRestored(false);
      setDraftStatus({ kind: "idle" });
      setSeedKey(`discarded-${assignment.id}-${Date.now()}`);
      notify({ title: t("toastDraftDiscardedTitle"), message: t("toastDraftDiscardedMessage"), tone: "success" });
    } catch {
      notify({
        title: t("toastDraftDiscardFailedTitle"),
        message: t("toastDraftDiscardFailedMessage"),
        tone: "error",
      });
    }
  }

  const hasDraft =
    restored || draftStatus.kind === "saved" || draftAttachments.length > 0;

  if (!loaded) {
    return (
      <div className="mt-5 space-y-3" aria-busy="true">
        <div className="h-5 w-40 animate-pulse rounded-full bg-navy/10" />
        <div className="h-40 animate-pulse rounded-2xl bg-mist" />
        <div className="h-11 w-44 animate-pulse rounded-full bg-navy/10" />
      </div>
    );
  }

  return (
    <div className="mt-5">
      <p className="text-sm font-semibold text-ink">{isResubmit ? t("resubmit") : t("submitAssignment")}</p>

      {modes.includes("text") ? (
        <div className="mt-3">
          <p className="mb-2 text-sm font-semibold text-ink">{t("submissionTextLabel")}</p>
          <RichTextEditor
            initialBlocks={blocks}
            seedKey={seedKey}
            placeholder={t("submissionPlaceholder")}
            ariaLabel={t("submissionTextLabel")}
            error={textError}
            errorId="submission-content-error"
            imageAccept={imageTypes.map((type) => `.${type}`).join(",")}
            allowImage={modes.includes("file") && imageTypes.length > 0}
            imageSrc={(block) => {
              if (block.url) return block.url;
              const attachment = draftAttachments.find((item) => item.id === block.attachment_id);
              return attachment ? attachmentDownloadUrl(attachment) : null;
            }}
            onChange={(nextBlocks) => {
              editedRef.current = true;
              setBlocks(nextBlocks);
              if (textError) setTextError(null);
              if (formError) setFormError(null);
            }}
            onUploadImage={onUploadImage}
            onImageError={() => undefined}
          />
        </div>
      ) : null}

      {modes.includes("file") ? (
        <div className="mt-4">
          <p className="text-sm font-semibold text-ink">{t("submissionFilesLabel")}</p>
          <p className="mt-1 text-xs leading-5 text-ink/60">
            {t("submissionFilesHint", {
              types: allowedTypes.join(", "),
              count: maxFiles,
              size: maxFileSizeMb,
            })}
          </p>
          <label
            className={`mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:bg-navy/5 ${uploadingFiles ? "pointer-events-none opacity-60" : ""}`}
          >
            <PlusIcon className="h-4 w-4" />
            {t("submissionFilesChoose")}
            <input
              type="file"
              multiple
              accept={allowedTypes.map((type) => `.${type}`).join(",")}
              aria-label={t("submissionFilesChoose")}
              className="hidden"
              onChange={(event) => {
                void onPickFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          {listedDraftFiles.length === 0 && localFiles.length === 0 ? (
            <p className="mt-2 rounded-2xl bg-mist px-4 py-3 text-sm text-ink/60">{t("submissionFilesEmpty")}</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {listedDraftFiles.map((attachment) => (
                <li
                  key={attachment.id}
                  className="flex items-center gap-2.5 rounded-2xl border border-navy/10 bg-white px-3.5 py-2.5 text-sm text-ink"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy/10 text-navy">
                    <FileIcon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{attachment.original_name}</span>
                  <span className="shrink-0 text-xs text-ink/55">{formatFileSize(attachment.size)}</span>
                  <button
                    type="button"
                    aria-label={t("submissionFileRemove", { name: attachment.original_name })}
                    onClick={() => removeDraftFile(attachment)}
                    className="shrink-0 cursor-pointer rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    {t("remove")}
                  </button>
                </li>
              ))}
              {localFiles.map((file, index) => (
                <li
                  key={`${file.name}-${index}`}
                  className="flex items-center gap-2.5 rounded-2xl border border-amber-brand/50 bg-amber-brand/10 px-3.5 py-2.5 text-sm text-ink"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-amber-800">
                    <FileIcon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
                  <span className="shrink-0 text-xs text-ink/55">{formatFileSize(file.size)}</span>
                  <button
                    type="button"
                    aria-label={t("submissionFileRemove", { name: file.name })}
                    onClick={() => {
                      setLocalFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
                      setFilesError(null);
                    }}
                    className="shrink-0 cursor-pointer rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    {t("remove")}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <FieldError id="submission-files-error" message={filesError} />
        </div>
      ) : null}

      {modes.includes("url") ? (
        <div className="mt-2">
          <p className="text-sm font-semibold text-ink">{t("submissionLinksLabel")}</p>
          <p className="mt-1 text-xs leading-5 text-ink/60">{t("submissionLinksHint")}</p>
          <div className="mt-2 space-y-2">
            {links.map((link, index) => (
              <div key={index}>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={link.url}
                    inputMode="url"
                    placeholder={t("submissionLinkUrlPlaceholder")}
                    aria-label={`${t("submissionLinksLabel")} ${index + 1}`}
                    aria-invalid={Boolean(linkErrors[index])}
                    onChange={(event) => {
                      editedRef.current = true;
                      setLinks((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, url: event.target.value } : item,
                        ),
                      );
                      setLinkErrors((current) => current.map((item, itemIndex) => (itemIndex === index ? null : item)));
                      if (formError) setFormError(null);
                    }}
                    className={`min-w-0 flex-1 rounded-full bg-white px-4 py-2.5 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 sm:min-w-64 ${linkErrors[index] ? inputErrorRing : ""}`}
                  />
                  <input
                    value={link.title ?? ""}
                    placeholder={t("submissionLinkTitlePlaceholder")}
                    aria-label={t("submissionLinkTitlePlaceholder")}
                    onChange={(event) => {
                      editedRef.current = true;
                      setLinks((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, title: event.target.value } : item,
                        ),
                      );
                    }}
                    className="min-w-0 flex-1 rounded-full bg-white px-4 py-2.5 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 sm:min-w-44"
                  />
                  {links.length > 1 ? (
                    <button
                      type="button"
                      aria-label={t("submissionLinkRemove", { index: index + 1 })}
                      onClick={() => {
                        editedRef.current = true;
                        setLinks((current) => current.filter((_, itemIndex) => itemIndex !== index));
                        setLinkErrors((current) => current.filter((_, itemIndex) => itemIndex !== index));
                      }}
                      className="shrink-0 cursor-pointer rounded-full bg-mist px-3.5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      {t("remove")}
                    </button>
                  ) : null}
                </div>
                <FieldError message={linkErrors[index]} />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setLinks((current) => [...current, { url: "", title: "" }])}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-navy/20 bg-white px-4 py-2 text-sm font-semibold text-navy transition hover:bg-navy/5"
          >
            <PlusIcon className="h-4 w-4" /> {t("submissionLinkAdd")}
          </button>
        </div>
      ) : null}

      <FieldError message={formError} />

      <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium" role="status">
        {draftStatus.kind === "saving" ? <span className="text-ink/55">{t("draftSaving")}</span> : null}
        {draftStatus.kind === "saved" ? (
          <span className="text-teal-brand">
            {restored ? `${t("draftRestored")} ` : ""}
            {t("draftSavedAt", { time: draftStatus.at.toLocaleTimeString() })}
          </span>
        ) : null}
        {draftStatus.kind === "error" ? <span className="text-red-700">{t("draftSaveFailed")}</span> : null}
        {draftStatus.kind === "conflict" ? <span className="text-amber-800">{t("toastDraftConflictTitle")}</span> : null}
        {hasDraft ? (
          <button
            type="button"
            onClick={() => setDiscardOpen(true)}
            className="cursor-pointer font-semibold text-red-700 underline-offset-4 hover:underline"
          >
            {t("draftDiscard")}
          </button>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={submitting || uploadingFiles}
          onClick={() => void onSubmit()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          <SendIcon className="h-4 w-4" />
          {isResubmit ? t("resubmitButton") : t("submitAssignment")}
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-full bg-mist px-5 py-2.5 text-sm font-semibold text-navy hover:bg-navy/10"
          >
            {t("cancel")}
          </button>
        ) : null}
      </div>

      <ConfirmDialog
        open={discardOpen}
        title={t("draftDiscardConfirmTitle")}
        confirmLabel={t("draftDiscard")}
        cancelLabel={t("cancel")}
        onConfirm={() => void discardDraft()}
        onCancel={() => setDiscardOpen(false)}
      >
        {t("draftDiscardConfirmMessage")}
      </ConfirmDialog>
    </div>
  );
}
