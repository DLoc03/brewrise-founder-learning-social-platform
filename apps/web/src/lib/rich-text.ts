/**
 * A2 rich-text block model. Submissions store a JSON block tree instead of
 * raw HTML (survey decision 3), so rendering is consistent and never needs
 * HTML sanitising. The editor is self-built on contentEditable; this module
 * owns the pure conversions: unknown payload -> blocks, blocks -> plain
 * text, blocks -> escaped HTML (editor seed only), editor DOM -> blocks.
 */

export type InlineMark = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
};

export type RichBlock =
  | { type: "paragraph"; children: InlineMark[] }
  | { type: "heading"; level: 1 | 2 | 3; children: InlineMark[] }
  | { type: "list"; ordered: boolean; items: InlineMark[][] }
  | { type: "quote"; children: InlineMark[] }
  | { type: "table"; rows: string[][] }
  | { type: "image"; attachment_id: number | null; alt: string; url: string | null };

/** Only http(s) links survive into stored blocks (no javascript:/data:). */
export function safeHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function normalizeInline(value: unknown): InlineMark[] {
  if (typeof value === "string") return value ? [{ text: value }] : [];
  if (!Array.isArray(value)) return [];
  const marks: InlineMark[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      if (item) marks.push({ text: item });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const text = typeof record.text === "string" ? record.text : "";
    if (!text) continue;
    const mark: InlineMark = { text };
    if (record.bold === true) mark.bold = true;
    if (record.italic === true) mark.italic = true;
    if (record.underline === true) mark.underline = true;
    const href = safeHref(record.href ?? record.url);
    if (href) mark.href = href;
    marks.push(mark);
  }
  return marks;
}

/**
 * Accept the block tree as an array, a JSON string, or a slightly different
 * server shape (`text` instead of `children`, string list items) and return
 * a clean tree. Unknown block types are dropped, never rendered raw.
 */
export function normalizeBlocks(value: unknown): RichBlock[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      parsed = JSON.parse(value);
    } catch {
      return plainTextToBlocks(value);
    }
  }
  if (!Array.isArray(parsed)) return [];
  const blocks: RichBlock[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const children = normalizeInline(record.children ?? record.text ?? record.content);
    switch (record.type) {
      case "paragraph":
        blocks.push({ type: "paragraph", children });
        break;
      case "heading": {
        const level = record.level === 1 || record.level === 3 ? record.level : 2;
        blocks.push({ type: "heading", level, children });
        break;
      }
      case "quote":
        blocks.push({ type: "quote", children });
        break;
      case "list": {
        const rawItems = Array.isArray(record.items) ? record.items : [];
        const items = rawItems
          .map((entry) =>
            Array.isArray(entry) || typeof entry === "string"
              ? normalizeInline(entry)
              : normalizeInline((entry as Record<string, unknown> | null)?.children ?? (entry as Record<string, unknown> | null)?.text),
          )
          .filter((entry) => entry.length > 0);
        if (items.length > 0) blocks.push({ type: "list", ordered: record.ordered === true, items });
        break;
      }
      case "table": {
        const rawRows = Array.isArray(record.rows) ? record.rows : [];
        const rows = rawRows
          .filter((row): row is unknown[] => Array.isArray(row))
          .map((row) => row.map((cell) => (typeof cell === "string" ? cell : String(cell ?? ""))));
        if (rows.length > 0) blocks.push({ type: "table", rows });
        break;
      }
      case "image": {
        const attachmentId =
          typeof record.attachment_id === "number"
            ? record.attachment_id
            : typeof record.attachmentId === "number"
              ? record.attachmentId
              : null;
        const url = typeof record.url === "string" && /^(https?:\/\/|\/)/.test(record.url) ? record.url : null;
        blocks.push({
          type: "image",
          attachment_id: attachmentId,
          alt: typeof record.alt === "string" ? record.alt : "",
          url,
        });
        break;
      }
      default:
        break;
    }
  }
  return blocks;
}

/** Legacy plain submissions render as paragraphs, one per blank-line gap. */
export function plainTextToBlocks(content: string | null | undefined): RichBlock[] {
  if (!content || !content.trim()) return [];
  return content
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => ({ type: "paragraph" as const, children: [{ text: part }] }));
}

/** Blocks for a submission/draft payload: rich tree, else legacy plain text. */
export function blocksOf(source: {
  content?: string | null;
  content_format?: string | null;
  content_blocks?: unknown;
}): RichBlock[] {
  const blocks = normalizeBlocks(source.content_blocks);
  if (blocks.length > 0) return blocks;
  return plainTextToBlocks(source.content);
}

function inlineText(marks: InlineMark[]): string {
  return marks.map((mark) => mark.text).join("");
}

export function blocksToPlainText(blocks: RichBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case "list":
          return block.items.map(inlineText).join("\n");
        case "table":
          return block.rows.map((row) => row.join(" | ")).join("\n");
        case "image":
          return block.alt;
        default:
          return inlineText(block.children);
      }
    })
    .filter((part) => part.trim())
    .join("\n\n")
    .trim();
}

export function isEmptyBlocks(blocks: RichBlock[]): boolean {
  return blocks.every((block) => {
    if (block.type === "image") return false;
    if (block.type === "table") return block.rows.every((row) => row.every((cell) => !cell.trim()));
    if (block.type === "list") return block.items.every((item) => !inlineText(item).trim());
    return !inlineText(block.children).trim();
  });
}

/** Attachment ids referenced by image blocks; they count toward max_files. */
export function imageAttachmentIds(blocks: RichBlock[]): number[] {
  const ids: number[] = [];
  for (const block of blocks) {
    if (block.type === "image" && block.attachment_id !== null && !ids.includes(block.attachment_id)) {
      ids.push(block.attachment_id);
    }
  }
  return ids;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineHtml(marks: InlineMark[]): string {
  return marks
    .map((mark) => {
      let html = escapeHtml(mark.text).replace(/\n/g, "<br>");
      if (mark.underline) html = `<u>${html}</u>`;
      if (mark.italic) html = `<em>${html}</em>`;
      if (mark.bold) html = `<strong>${html}</strong>`;
      if (mark.href) html = `<a href="${escapeHtml(mark.href)}" target="_blank" rel="noreferrer">${html}</a>`;
      return html;
    })
    .join("");
}

/**
 * Escaped HTML used only to seed the contentEditable editor. Read-only
 * rendering goes through React elements (components/rich-text.tsx), never
 * innerHTML, so stored content cannot inject markup into a reader's page.
 * `imageSrc` resolves an image block to a preview/download URL.
 */
export function blocksToHtml(
  blocks: RichBlock[],
  imageSrc?: (block: Extract<RichBlock, { type: "image" }>) => string | null,
): string {
  if (blocks.length === 0) return "<p><br></p>";
  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
          return `<h${block.level}>${inlineHtml(block.children) || "<br>"}</h${block.level}>`;
        case "quote":
          return `<blockquote>${inlineHtml(block.children) || "<br>"}</blockquote>`;
        case "list": {
          const tag = block.ordered ? "ol" : "ul";
          return `<${tag}>${block.items.map((item) => `<li>${inlineHtml(item) || "<br>"}</li>`).join("")}</${tag}>`;
        }
        case "table":
          return `<table><tbody>${block.rows
            .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell) || "<br>"}</td>`).join("")}</tr>`)
            .join("")}</tbody></table>`;
        case "image": {
          const src = imageSrc?.(block) ?? block.url;
          const idAttr = block.attachment_id !== null ? ` data-attachment-id="${block.attachment_id}"` : "";
          return `<p><img${idAttr} alt="${escapeHtml(block.alt)}"${src ? ` src="${escapeHtml(src)}"` : ""}></p>`;
        }
        default:
          return `<p>${inlineHtml(block.children) || "<br>"}</p>`;
      }
    })
    .join("");
}

/** Minimal structural DOM surface so serialisation is unit-testable. */
export type DomLike = {
  nodeType: number;
  tagName?: string;
  textContent?: string | null;
  childNodes?: ArrayLike<DomLike>;
  getAttribute?: (name: string) => string | null;
};

function childrenOf(node: DomLike): DomLike[] {
  return node.childNodes ? Array.from(node.childNodes) : [];
}

function collectInline(node: DomLike, inherited: Omit<InlineMark, "text">, out: InlineMark[]): void {
  if (node.nodeType === 3) {
    const text = node.textContent ?? "";
    if (text) out.push({ text, ...inherited });
    return;
  }
  if (node.nodeType !== 1) return;
  const tag = (node.tagName ?? "").toUpperCase();
  if (tag === "BR") {
    out.push({ text: "\n", ...inherited });
    return;
  }
  if (tag === "IMG") return;
  const marks: Omit<InlineMark, "text"> = { ...inherited };
  if (tag === "STRONG" || tag === "B") marks.bold = true;
  if (tag === "EM" || tag === "I") marks.italic = true;
  if (tag === "U") marks.underline = true;
  if (tag === "A") {
    const href = safeHref(node.getAttribute?.("href"));
    if (href) marks.href = href;
  }
  for (const child of childrenOf(node)) collectInline(child, marks, out);
}

function inlineOf(node: DomLike): InlineMark[] {
  const out: InlineMark[] = [];
  for (const child of childrenOf(node)) collectInline(child, {}, out);
  // Merge neighbours with identical marks and drop edge line breaks the
  // browser inserts for empty lines.
  const merged: InlineMark[] = [];
  for (const mark of out) {
    const previous = merged[merged.length - 1];
    if (
      previous &&
      previous.bold === mark.bold &&
      previous.italic === mark.italic &&
      previous.underline === mark.underline &&
      previous.href === mark.href
    ) {
      previous.text += mark.text;
    } else {
      merged.push({ ...mark });
    }
  }
  while (merged.length > 0 && merged[0].text.replace(/\n/g, "") === "") merged.shift();
  while (merged.length > 0 && merged[merged.length - 1].text.replace(/\n/g, "") === "") merged.pop();
  if (merged.length > 0) {
    merged[0] = { ...merged[0], text: merged[0].text.replace(/^\n+/, "") };
    const last = merged.length - 1;
    merged[last] = { ...merged[last], text: merged[last].text.replace(/\n+$/, "") };
  }
  return merged.filter((mark) => mark.text.length > 0);
}

function imageBlockOf(node: DomLike): RichBlock {
  const rawId = node.getAttribute?.("data-attachment-id");
  const parsed = rawId ? Number(rawId) : NaN;
  const src = node.getAttribute?.("src");
  return {
    type: "image",
    attachment_id: Number.isFinite(parsed) ? parsed : null,
    // blob: preview URLs are session-local and must never be stored.
    url: src && /^(https?:\/\/|\/)/.test(src) ? src : null,
    alt: node.getAttribute?.("alt") ?? "",
  };
}

function findImages(node: DomLike, out: RichBlock[]): void {
  if (node.nodeType === 1 && (node.tagName ?? "").toUpperCase() === "IMG") {
    out.push(imageBlockOf(node));
    return;
  }
  for (const child of childrenOf(node)) findImages(child, out);
}

function serializeNode(node: DomLike, blocks: RichBlock[]): void {
  if (node.nodeType === 3) {
    const text = (node.textContent ?? "").trim();
    if (text) blocks.push({ type: "paragraph", children: [{ text }] });
    return;
  }
  if (node.nodeType !== 1) return;
  const tag = (node.tagName ?? "").toUpperCase();
  if (tag === "IMG") {
    blocks.push(imageBlockOf(node));
    return;
  }
  if (tag === "UL" || tag === "OL") {
    const items = childrenOf(node)
      .filter((child) => (child.tagName ?? "").toUpperCase() === "LI")
      .map(inlineOf)
      .filter((item) => item.length > 0);
    if (items.length > 0) blocks.push({ type: "list", ordered: tag === "OL", items });
    return;
  }
  if (tag === "TABLE") {
    const rows: string[][] = [];
    const walkRows = (current: DomLike) => {
      for (const child of childrenOf(current)) {
        const childTag = (child.tagName ?? "").toUpperCase();
        if (childTag === "TR") {
          rows.push(
            childrenOf(child)
              .filter((cell) => ["TD", "TH"].includes((cell.tagName ?? "").toUpperCase()))
              .map((cell) => (cell.textContent ?? "").trim()),
          );
        } else {
          walkRows(child);
        }
      }
    };
    walkRows(node);
    if (rows.length > 0) blocks.push({ type: "table", rows });
    return;
  }
  if (tag === "H1" || tag === "H2" || tag === "H3") {
    blocks.push({ type: "heading", level: Number(tag[1]) as 1 | 2 | 3, children: inlineOf(node) });
    return;
  }
  if (tag === "BLOCKQUOTE") {
    blocks.push({ type: "quote", children: inlineOf(node) });
    return;
  }
  // P / DIV / SECTION / FIGURE / SPAN wrappers: images inside become their
  // own block; nested block children recurse; plain inline content becomes
  // one paragraph.
  const images: RichBlock[] = [];
  findImages(node, images);
  const blockTags = new Set(["P", "DIV", "UL", "OL", "TABLE", "H1", "H2", "H3", "BLOCKQUOTE", "FIGURE", "SECTION"]);
  const hasNestedBlocks = childrenOf(node).some((child) => blockTags.has((child.tagName ?? "").toUpperCase()));
  if (hasNestedBlocks) {
    for (const child of childrenOf(node)) serializeNode(child, blocks);
    return;
  }
  const children = inlineOf(node);
  if (children.length > 0) blocks.push({ type: "paragraph", children });
  blocks.push(...images);
}

/** Serialise the contentEditable root into the stored block tree. */
export function serializeEditorDom(root: DomLike): RichBlock[] {
  const blocks: RichBlock[] = [];
  for (const child of childrenOf(root)) serializeNode(child, blocks);
  // A trailing empty paragraph is editing scaffolding, not content.
  while (
    blocks.length > 1 &&
    blocks[blocks.length - 1].type === "paragraph" &&
    inlineText((blocks[blocks.length - 1] as { children: InlineMark[] }).children).trim() === ""
  ) {
    blocks.pop();
  }
  return blocks;
}
