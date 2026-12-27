import { describe, expect, it } from "vitest";
import {
  blocksOf,
  blocksToHtml,
  blocksToPlainText,
  imageAttachmentIds,
  isEmptyBlocks,
  normalizeBlocks,
  plainTextToBlocks,
  serializeEditorDom,
  type DomLike,
} from "./rich-text";

describe("normalizeBlocks", () => {
  it("parses a JSON string and drops unknown blocks and unsafe links", () => {
    const blocks = normalizeBlocks(
      JSON.stringify([
        { type: "heading", level: 2, children: [{ text: "Plan" }] },
        { type: "paragraph", children: [{ text: "See ", bold: true }, { text: "x", href: "javascript:alert(1)" }] },
        { type: "video", url: "https://example.com" },
        { type: "list", ordered: false, items: ["one", [{ text: "two" }]] },
        { type: "table", rows: [["a", "b"]] },
        { type: "image", attachment_id: 7, alt: "chart.png", url: "blob:local" },
      ]),
    );
    expect(blocks).toHaveLength(5);
    expect(blocks[1]).toEqual({
      type: "paragraph",
      children: [{ text: "See ", bold: true }, { text: "x" }],
    });
    expect(blocks[4]).toEqual({ type: "image", attachment_id: 7, alt: "chart.png", url: null });
    expect(imageAttachmentIds(blocks)).toEqual([7]);
  });

  it("accepts text-shaped blocks from the server", () => {
    expect(normalizeBlocks([{ type: "quote", text: "evidence" }])).toEqual([
      { type: "quote", children: [{ text: "evidence" }] },
    ]);
  });
});

describe("legacy plain content", () => {
  it("renders as paragraphs split on blank lines", () => {
    expect(plainTextToBlocks("First line\nstill first\n\nSecond")).toEqual([
      { type: "paragraph", children: [{ text: "First line\nstill first" }] },
      { type: "paragraph", children: [{ text: "Second" }] },
    ]);
    expect(blocksOf({ content: "old submission", content_format: "plain", content_blocks: null })).toEqual([
      { type: "paragraph", children: [{ text: "old submission" }] },
    ]);
  });

  it("prefers the rich tree and derives plain text for the content field", () => {
    const blocks = blocksOf({
      content: "fallback",
      content_format: "rich",
      content_blocks: [
        { type: "paragraph", children: [{ text: "Hello ", bold: true }, { text: "world" }] },
        { type: "list", ordered: true, items: [[{ text: "a" }], [{ text: "b" }]] },
      ],
    });
    expect(blocksToPlainText(blocks)).toBe("Hello world\n\na\nb");
    expect(isEmptyBlocks(blocks)).toBe(false);
    expect(isEmptyBlocks([{ type: "paragraph", children: [{ text: "  " }] }])).toBe(true);
    expect(isEmptyBlocks([{ type: "image", attachment_id: 1, alt: "", url: null }])).toBe(false);
  });
});

describe("blocksToHtml (editor seed)", () => {
  it("escapes stored text so it cannot inject markup into the editor", () => {
    const html = blocksToHtml([
      { type: "paragraph", children: [{ text: '<script>alert("x")</script>' }] },
    ]);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

function el(tagName: string, children: DomLike[] = [], attrs: Record<string, string> = {}): DomLike {
  return {
    nodeType: 1,
    tagName,
    childNodes: children,
    textContent: children.map((child) => child.textContent ?? "").join(""),
    getAttribute: (name) => attrs[name] ?? null,
  };
}
function text(value: string): DomLike {
  return { nodeType: 3, textContent: value };
}

describe("serializeEditorDom", () => {
  it("serialises marks, heading, list, quote, table and image blocks", () => {
    const root = el("DIV", [
      el("H2", [text("Result")]),
      el("P", [text("Sales "), el("STRONG", [text("grew")]), text(" "), el("A", [text("proof")], { href: "https://example.com" })]),
      el("UL", [el("LI", [text("one")]), el("LI", [el("EM", [text("two")])])]),
      el("BLOCKQUOTE", [text("quoted")]),
      el("TABLE", [el("TBODY", [el("TR", [el("TD", [text("a")]), el("TD", [text("1")])])])]),
      el("P", [el("IMG", [], { "data-attachment-id": "42", alt: "chart.png", src: "blob:preview" })]),
      el("P", [el("BR")]),
    ]);
    expect(serializeEditorDom(root)).toEqual([
      { type: "heading", level: 2, children: [{ text: "Result" }] },
      {
        type: "paragraph",
        children: [
          { text: "Sales " },
          { text: "grew", bold: true },
          { text: " " },
          { text: "proof", href: "https://example.com/" },
        ],
      },
      { type: "list", ordered: false, items: [[{ text: "one" }], [{ text: "two", italic: true }]] },
      { type: "quote", children: [{ text: "quoted" }] },
      { type: "table", rows: [["a", "1"]] },
      { type: "image", attachment_id: 42, alt: "chart.png", url: null },
    ]);
  });
});
