"use client";

/**
 * Self-built rich-text editor (A2, no external library): contentEditable
 * plus a toolbar for bold/italic/underline/heading/lists/quote/link/table/
 * image. Content is serialised to the JSON block tree in lib/rich-text;
 * read-only rendering uses React elements, never innerHTML.
 */

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  blocksToHtml,
  blocksToPlainText,
  isEmptyBlocks,
  safeHref,
  serializeEditorDom,
  type InlineMark,
  type RichBlock,
} from "@/lib/rich-text";
import { FieldError, inputErrorRing } from "./feedback";

function renderInline(marks: InlineMark[]): ReactNode {
  return marks.map((mark, index) => {
    let node: ReactNode = mark.text;
    if (mark.underline) node = <u>{node}</u>;
    if (mark.italic) node = <em>{node}</em>;
    if (mark.bold) node = <strong>{node}</strong>;
    if (mark.href) {
      node = (
        <a href={mark.href} target="_blank" rel="noreferrer" className="font-medium text-navy underline underline-offset-2">
          {node}
        </a>
      );
    }
    return <span key={index}>{node}</span>;
  });
}

/** Read-only block rendering for learner history and the grading queue. */
export function RichBlocksView({
  blocks,
  imageSrc,
}: {
  blocks: RichBlock[];
  /** Resolve an image block to a viewable URL (download route / preview). */
  imageSrc?: (block: Extract<RichBlock, { type: "image" }>) => string | null;
}) {
  const t = useTranslations("learning");
  if (isEmptyBlocks(blocks)) {
    return <p className="text-sm italic text-ink/55">{t("submissionNoText")}</p>;
  }
  return (
    <div className="rich-content text-sm leading-6 text-ink/85">
      {blocks.map((block, index) => {
        switch (block.type) {
          case "heading": {
            const className = block.level === 1 ? "text-xl" : block.level === 2 ? "text-lg" : "text-base";
            const Tag = block.level === 1 ? "h3" : block.level === 2 ? "h4" : "h5";
            return (
              <Tag key={index} className={`mt-3 font-bold text-ink first:mt-0 ${className}`}>
                {renderInline(block.children)}
              </Tag>
            );
          }
          case "quote":
            return (
              <blockquote key={index} className="mt-3 border-l-4 border-amber-brand/60 bg-white/60 px-4 py-2 italic first:mt-0">
                {renderInline(block.children)}
              </blockquote>
            );
          case "list": {
            const Tag = block.ordered ? "ol" : "ul";
            return (
              <Tag key={index} className={`mt-2 space-y-1 pl-6 first:mt-0 ${block.ordered ? "list-decimal" : "list-disc"}`}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{renderInline(item)}</li>
                ))}
              </Tag>
            );
          }
          case "table":
            return (
              <div key={index} className="mt-3 overflow-x-auto first:mt-0">
                <table className="w-full border-collapse overflow-hidden rounded-xl bg-white text-left">
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className={rowIndex === 0 ? "bg-navy/5 font-semibold text-ink" : ""}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="bg-mist/50 px-3 py-2 align-top">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "image": {
            const src = imageSrc?.(block) ?? block.url;
            return (
              <figure key={index} className="mt-3 first:mt-0">
                {src ? (
                  // Attachment previews come from the authenticated API, so a
                  // plain img is used instead of the Next image optimiser.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt={block.alt}
                    className="max-h-96 w-auto max-w-full rounded-2xl bg-mist object-contain"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                ) : null}
                {block.alt ? <figcaption className="mt-1 text-xs text-ink/55">{block.alt}</figcaption> : null}
              </figure>
            );
          }
          default:
            return (
              <p key={index} className="mt-2 whitespace-pre-wrap first:mt-0">
                {renderInline(block.children)}
              </p>
            );
        }
      })}
    </div>
  );
}

export type EditorImageUpload = { attachmentId: number; alt: string; previewUrl: string };

export function RichTextEditor({
  initialBlocks,
  seedKey,
  placeholder,
  ariaLabel,
  error,
  errorId,
  imageAccept,
  allowImage = true,
  imageSrc,
  onChange,
  onUploadImage,
  onImageError,
}: {
  initialBlocks: RichBlock[];
  /** Remount/reseed when this changes (assignment switch, draft restore). */
  seedKey: string;
  placeholder: string;
  ariaLabel: string;
  error?: string | null;
  errorId?: string;
  /** e.g. ".png,.jpg" — image types the assignment allows. */
  imageAccept: string;
  /** False when the assignment does not accept files (images count as files). */
  allowImage?: boolean;
  imageSrc?: (block: Extract<RichBlock, { type: "image" }>) => string | null;
  onChange: (blocks: RichBlock[], plainText: string) => void;
  /** Upload through the draft-attachment endpoint; counts as a file. */
  onUploadImage: (file: File) => Promise<EditorImageUpload>;
  onImageError: () => void;
}) {
  const t = useTranslations("learning");
  const tv = useTranslations("validation");
  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const seededKeyRef = useRef<string | null>(null);
  const [empty, setEmpty] = useState(() => isEmptyBlocks(initialBlocks));
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Seed once per seedKey: re-seeding on every keystroke would lose the caret.
  useEffect(() => {
    if (!editorRef.current || seededKeyRef.current === seedKey) return;
    seededKeyRef.current = seedKey;
    editorRef.current.innerHTML = blocksToHtml(initialBlocks, imageSrc);
    setEmpty(isEmptyBlocks(initialBlocks));
    // initialBlocks/imageSrc are read at seed time only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);

  function emit() {
    if (!editorRef.current) return;
    const blocks = serializeEditorDom(editorRef.current);
    setEmpty(isEmptyBlocks(blocks));
    onChange(blocks, blocksToPlainText(blocks));
  }

  function exec(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    emit();
  }

  function saveSelection() {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0 && editorRef.current?.contains(selection.anchorNode)) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    editorRef.current?.focus();
    const selection = window.getSelection();
    if (selection && savedRangeRef.current) {
      selection.removeAllRanges();
      selection.addRange(savedRangeRef.current);
    }
  }

  // Major-section headings carry a level (H1/H2/H3) so a lesson mini
  // table of contents can be derived from the block tree later.
  function toggleHeading(level: 1 | 2 | 3) {
    saveSelection();
    const selection = window.getSelection();
    let node: Node | null = selection?.anchorNode ?? null;
    let currentTag = "";
    while (node && node !== editorRef.current) {
      if (node instanceof HTMLElement && /^H[1-3]$/.test(node.tagName)) currentTag = node.tagName;
      node = node.parentNode;
    }
    exec("formatBlock", currentTag === `H${level}` ? "p" : `h${level}`);
  }

  function applyLink() {
    const href = safeHref(linkUrl);
    if (!href) {
      setLinkError(tv("editorLinkInvalid"));
      return;
    }
    setLinkError(null);
    setLinkOpen(false);
    setLinkUrl("");
    restoreSelection();
    const selection = window.getSelection();
    if (selection && selection.isCollapsed) {
      document.execCommand("insertHTML", false, `<a href="${href}" target="_blank" rel="noreferrer">${href}</a>&nbsp;`);
    } else {
      document.execCommand("createLink", false, href);
    }
    emit();
  }

  function insertTable() {
    restoreSelection();
    const cell = "<td><br></td>";
    document.execCommand(
      "insertHTML",
      false,
      `<table><tbody><tr>${cell.repeat(3)}</tr><tr>${cell.repeat(3)}</tr></tbody></table><p><br></p>`,
    );
    emit();
  }

  async function insertImage(file: File) {
    saveSelection();
    setUploadingImage(true);
    try {
      const uploaded = await onUploadImage(file);
      restoreSelection();
      const alt = uploaded.alt.replace(/"/g, "&quot;");
      document.execCommand(
        "insertHTML",
        false,
        `<p><img data-attachment-id="${uploaded.attachmentId}" alt="${alt}" src="${uploaded.previewUrl}"></p><p><br></p>`,
      );
      emit();
    } catch {
      onImageError();
    } finally {
      setUploadingImage(false);
    }
  }

  const toolButton =
    "grid h-9 min-w-9 cursor-pointer place-items-center rounded-xl bg-white px-2 text-sm font-semibold text-navy transition hover:bg-navy/5 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div>
      <div
        className={`overflow-hidden rounded-2xl border bg-white ${error ? "border-red-400 ring-2 ring-red-500/40" : "border-navy/15 focus-within:border-navy/35 focus-within:ring-2 focus-within:ring-navy/15"}`}
      >
        <div className="flex flex-wrap items-center gap-1.5 bg-mist px-2.5 py-2" role="toolbar" aria-label={ariaLabel}>
          {/* onMouseDown preventDefault keeps the text selection alive. */}
          <button type="button" title={t("editorBold")} aria-label={t("editorBold")} className={`${toolButton} font-black`} onMouseDown={(e) => e.preventDefault()} onClick={() => exec("bold")}>B</button>
          <button type="button" title={t("editorItalic")} aria-label={t("editorItalic")} className={`${toolButton} italic`} onMouseDown={(e) => e.preventDefault()} onClick={() => exec("italic")}>I</button>
          <button type="button" title={t("editorUnderline")} aria-label={t("editorUnderline")} className={`${toolButton} underline`} onMouseDown={(e) => e.preventDefault()} onClick={() => exec("underline")}>U</button>
          <span className="mx-0.5 h-6 w-px bg-navy/15" aria-hidden />
          {([1, 2, 3] as const).map((level) => (
            <button key={level} type="button" title={t("editorHeadingLevel", { level })} aria-label={t("editorHeadingLevel", { level })} className={toolButton} onMouseDown={(e) => e.preventDefault()} onClick={() => toggleHeading(level)}>H{level}</button>
          ))}
          <button type="button" title={t("editorBulletList")} aria-label={t("editorBulletList")} className={toolButton} onMouseDown={(e) => e.preventDefault()} onClick={() => exec("insertUnorderedList")}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4.5 w-4.5" aria-hidden><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" fill="currentColor" /><circle cx="4.5" cy="12" r="1" fill="currentColor" /><circle cx="4.5" cy="18" r="1" fill="currentColor" /></svg>
          </button>
          <button type="button" title={t("editorNumberedList")} aria-label={t("editorNumberedList")} className={toolButton} onMouseDown={(e) => e.preventDefault()} onClick={() => exec("insertOrderedList")}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4.5 w-4.5" aria-hidden><path d="M10 6h10M10 12h10M10 18h10M4 5v3M3 8h2.5M4 13.5c.8-.6 2-.2 2 .7 0 1-2 1.3-2 2.3h2.2" /></svg>
          </button>
          <button type="button" title={t("editorQuote")} aria-label={t("editorQuote")} className={toolButton} onMouseDown={(e) => e.preventDefault()} onClick={() => exec("formatBlock", "blockquote")}>
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden><path d="M5 17c-1.2-1-2-2.6-2-4.5C3 8.6 5.6 5.6 9.5 4.5l.8 2C7.8 7.4 6.6 8.8 6.4 10.5H9v6.5H5Zm10 0c-1.2-1-2-2.6-2-4.5 0-3.9 2.6-6.9 6.5-7.9l.8 2c-2.5.9-3.7 2.3-3.9 4H19v6.5h-4Z" /></svg>
          </button>
          <span className="mx-0.5 h-6 w-px bg-navy/15" aria-hidden />
          <button
            type="button"
            title={t("editorLink")}
            aria-label={t("editorLink")}
            aria-expanded={linkOpen}
            className={toolButton}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              saveSelection();
              setLinkOpen((open) => !open);
              setLinkError(null);
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4.5 w-4.5" aria-hidden><path d="M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
          </button>
          <button type="button" title={t("editorTable")} aria-label={t("editorTable")} className={toolButton} onMouseDown={(e) => e.preventDefault()} onClick={insertTable}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4.5 w-4.5" aria-hidden><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16M15 4v16" /></svg>
          </button>
          {allowImage ? (
            <>
            <button
              type="button"
              title={t("editorImage")}
              aria-label={t("editorImage")}
              disabled={uploadingImage}
              className={toolButton}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                saveSelection();
                fileInputRef.current?.click();
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4.5 w-4.5" aria-hidden><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m4 18 5.5-5.5 3 3L17 11l3 3.5" /></svg>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={imageAccept}
              className="hidden"
              aria-label={t("editorImage")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void insertImage(file);
              }}
            />
            </>
          ) : null}
        </div>
        {linkOpen ? (
          <div className="bg-mist/60 px-3 py-2.5">
            <div className="flex flex-wrap gap-2">
              <input
                value={linkUrl}
                onChange={(event) => {
                  setLinkUrl(event.target.value);
                  if (linkError) setLinkError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    applyLink();
                  }
                }}
                placeholder={t("editorLinkUrlPlaceholder")}
                aria-label={t("editorLink")}
                aria-invalid={Boolean(linkError)}
                className={`min-w-0 flex-1 rounded-full bg-white px-4 py-2 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2 ${linkError ? inputErrorRing : ""}`}
              />
              <button type="button" onClick={applyLink} className="cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                {t("editorLinkApply")}
              </button>
            </div>
            <FieldError message={linkError} />
          </div>
        ) : null}
        <div className="relative">
          {empty ? (
            <p className="pointer-events-none absolute left-4 top-3.5 text-sm text-ink/45">{placeholder}</p>
          ) : null}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={ariaLabel}
            aria-invalid={Boolean(error)}
            aria-describedby={errorId}
            className="rich-content min-h-36 px-4 py-3.5 text-sm leading-6 text-ink outline-none"
            onInput={emit}
            onBlur={saveSelection}
            onPaste={(event) => {
              // Plain-text paste only: foreign HTML never enters the block tree.
              event.preventDefault();
              const text = event.clipboardData.getData("text/plain");
              if (text) document.execCommand("insertText", false, text);
              emit();
            }}
          />
        </div>
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
