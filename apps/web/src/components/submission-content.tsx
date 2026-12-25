"use client";

/**
 * One submission's content wherever it is read: learner history and the
 * instructor grading queue. Rich blocks (or legacy plain paragraphs),
 * attachment download links, and submitted URLs.
 */

import { useTranslations } from "next-intl";
import { blocksOf } from "@/lib/rich-text";
import {
  attachmentDownloadUrl,
  formatFileSize,
  type Submission,
  type SubmissionAttachment,
  type SubmissionLink,
} from "@/lib/learning";
import { FileIcon } from "./icons";
import { RichBlocksView } from "./rich-text";

export function AttachmentList({
  attachments,
  submissionId,
}: {
  attachments: SubmissionAttachment[];
  submissionId?: number;
}) {
  const t = useTranslations("learning");
  if (attachments.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-bold uppercase tracking-wide text-ink/50">{t("attachmentsLabel")}</p>
      <ul className="mt-1.5 space-y-1.5">
        {attachments.map((attachment) => (
          <li key={attachment.id}>
            <a
              href={attachmentDownloadUrl(attachment)}
              download={attachment.original_name}
              aria-label={t("downloadFile", { name: attachment.original_name })}
              className="flex items-center gap-2.5 rounded-2xl border border-navy/10 bg-white px-3.5 py-2.5 text-sm font-medium text-navy transition hover:bg-navy/5"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy/10 text-navy">
                <FileIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 truncate">{attachment.original_name}</span>
              <span className="shrink-0 rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold uppercase text-ink/55">
                {attachment.extension || "file"}
              </span>
              <span className="shrink-0 text-xs text-ink/55">{formatFileSize(attachment.size)}</span>
            </a>
            {attachment.extension?.toLowerCase() === "zip" ? (
              <p className="mt-1 px-1 text-xs font-medium text-amber-800">{t("zipDownloadWarning")}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SubmissionLinkList({ links }: { links: SubmissionLink[] }) {
  const t = useTranslations("learning");
  const valid = links.filter((link) => /^https?:\/\//i.test(link.url));
  if (valid.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-bold uppercase tracking-wide text-ink/50">{t("linksLabel")}</p>
      <ul className="mt-1.5 space-y-1.5">
        {valid.map((link, index) => (
          <li key={`${link.url}-${index}`}>
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 rounded-2xl border border-navy/10 bg-white px-3.5 py-2.5 text-sm font-medium text-navy transition hover:bg-navy/5"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4 shrink-0" aria-hidden>
                <path d="M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                <path d="M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
              </svg>
              <span className="min-w-0">
                {link.title ? <span className="block truncate font-semibold">{link.title}</span> : null}
                <span className="block truncate text-xs font-normal text-ink/60 underline underline-offset-2">{link.url}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SubmissionContentView({ submission }: { submission: Submission }) {
  const blocks = blocksOf(submission);
  const attachments = submission.attachments ?? [];
  return (
    <div>
      <RichBlocksView
        blocks={blocks}
        imageSrc={(block) => {
          if (block.url) return block.url;
          const attachment = attachments.find((item) => item.id === block.attachment_id);
          return attachment ? attachmentDownloadUrl(attachment) : null;
        }}
      />
      <AttachmentList attachments={attachments} submissionId={submission.id} />
      <SubmissionLinkList links={submission.links ?? []} />
    </div>
  );
}
