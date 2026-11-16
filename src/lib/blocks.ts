import { parseHtmlFragment } from "@/lib/html";
import { pageLinkLabel, pageLinkTitleOf } from "@/lib/pageLink";
import type { Block, BlockType } from "@/types/entities";

/** Attributes of an opening tag. Quoted values are skipped whole, so a `>` inside one (a link to
 * a heading called "a > b") does not end the tag early. */
const TAG_ATTRIBUTES = String.raw`(?:[^>"']|"[^"]*"|'[^']*')*`;

/** Matches the HTML the pageLink Tiptap node renders/parses (see features/editor/nodes),
 * regardless of attribute order within the tag. */
const PAGE_LINK_ID_PATTERN = new RegExp(
  String.raw`<span\b(?=${TAG_ATTRIBUTES}\bdata-page-link\b)(?=${TAG_ATTRIBUTES}\bdata-page-id="([^"]+)")${TAG_ATTRIBUTES}>`,
  "g",
);
const HEADING_ATTRIBUTE_PATTERN = /\bdata-heading="([^"]*)"/;

function escapeText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** The heading text of a chip's opening tag, ready to sit between tags (an attribute value
 * already has `&` and quotes escaped, but may still hold a raw `<` or `>`). */
function headingOfOpenTag(openTag: string): string | null {
  const value = HEADING_ATTRIBUTE_PATTERN.exec(openTag)?.[1];
  return value ? value.replace(/</g, "&lt;").replace(/>/g, "&gt;") : null;
}

/** Every page id referenced by [[wikilink]] chips inside a block's stored HTML. */
export function extractPageLinkIdsFromHtml(html: string): string[] {
  const ids: string[] = [];
  for (const match of html.matchAll(PAGE_LINK_ID_PATTERN)) ids.push(match[1]);
  return ids;
}

const BLOCK_LINK_TARGET_PATTERN = new RegExp(
  String.raw`<span\b(?=${TAG_ATTRIBUTES}\bdata-page-link\b)(?=${TAG_ATTRIBUTES}\bdata-page-id="([^"]+)")(?=${TAG_ATTRIBUTES}\bdata-target-block="([^"]+)")${TAG_ATTRIBUTES}>`,
  "g",
);

export interface LinkTarget {
  pageId: string;
  blockId: string;
}

/** The page and block of every chip in a block's stored HTML that points at a block (a heading or any other). */
export function extractBlockLinkTargetsFromHtml(html: string): LinkTarget[] {
  if (!html.includes("data-target-block")) return [];
  return Array.from(html.matchAll(BLOCK_LINK_TARGET_PATTERN), (match) => ({
    pageId: match[1],
    blockId: match[2],
  }));
}

/**
 * Rewrites the displayed text of every wikilink chip pointing at `pageId`
 * to `newTitle`, leaving every other attribute (and every chip pointing
 * elsewhere) untouched. A chip's title is a snapshot taken at insertion
 * time, not a live lookup — this is what keeps it in sync when the target
 * page gets renamed later. Safe against a chip's HTML attribute order
 * varying (Tiptap's own serialization vs. hand-authored seed HTML don't
 * necessarily match byte-for-byte) since it reuses the same
 * order-independent matching as `extractPageLinkIdsFromHtml`. Chips are
 * Tiptap `atom` nodes — no nested markup ever lives inside one — so a
 * plain-text replacement between the tags is safe without a full HTML
 * parser.
 */
export function updateWikilinkTitlesInHtml(
  html: string,
  pageId: string,
  newTitle: string,
): string {
  const escapedId = pageId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(<span\\b(?=${TAG_ATTRIBUTES}\\bdata-page-link\\b)(?=${TAG_ATTRIBUTES}\\bdata-page-id="${escapedId}")${TAG_ATTRIBUTES}>)([^<]*)(</span>)`,
    "g",
  );
  return html.replace(
    pattern,
    (_match, openTag: string, _oldText: string, closeTag: string) =>
      `${openTag}${pageLinkLabel(escapeText(newTitle), headingOfOpenTag(openTag))}${closeTag}`,
  );
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Searchable plain text for a block, regardless of its content shape. */
export function extractPlainText(block: Block): string {
  const { content } = block;
  if (typeof content.html === "string") return stripHtml(content.html);
  if (typeof content.code === "string") return content.code;
  if (typeof content.latex === "string") return content.latex;
  if (Array.isArray(content.rows)) {
    return (content.rows as string[][]).flat().join(" ");
  }
  if (typeof content.alt === "string" || typeof content.caption === "string") {
    return [content.alt, content.caption].filter(Boolean).join(" ");
  }
  if (Array.isArray(content.columns)) {
    const columns = content.columns as { title: string; cards: { title: string }[] }[];
    const words: string[] = [];
    for (const col of columns) {
      words.push(col.title);
      for (const card of col.cards) words.push(card.title);
    }
    return words.join(" ");
  }
  return "";
}

/** How many characters of a block a link chip and the `[[Page^` menu show. */
export const BLOCK_LINK_LABEL_LENGTH = 60;

/**
 * The first words of a block, on one line, for a link chip or a menu row. Empty when the block
 * has no text (a divider, an image without alt text); the caller then names the block by its type.
 */
export function blockLinkLabel(block: Block): string {
  const text = extractPlainText(block).replace(/\s+/g, " ").trim();
  const characters = Array.from(text);
  if (characters.length <= BLOCK_LINK_LABEL_LENGTH) return text;
  return `${characters.slice(0, BLOCK_LINK_LABEL_LENGTH).join("").trimEnd()}…`;
}

/** How much text `buildSnippet` keeps on each side of a match. */
const SNIPPET_RADIUS = 40;

/** Short excerpt around a match, with an ellipsis on whichever side got cut off,
 * plus where the match starts *inside* that excerpt — so a caller can highlight
 * it. Both are computed together because the excerpt is trimmed and may gain a
 * leading ellipsis, and a separately derived offset would then be off by one. */
export function buildHighlightedSnippet(
  text: string,
  matchIndex: number,
  matchLength: number,
): { snippet: string; matchStart: number } {
  const start = Math.max(0, matchIndex - SNIPPET_RADIUS);
  const end = Math.min(text.length, matchIndex + matchLength + SNIPPET_RADIUS);
  const window = text.slice(start, end);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  const trimmedStart = window.length - window.trimStart().length;
  return {
    snippet: `${prefix}${window.trim()}${suffix}`,
    matchStart: prefix.length + Math.max(0, matchIndex - start - trimmedStart),
  };
}

/** Short excerpt around a match, with an ellipsis on whichever side got cut off. */
export function buildSnippet(text: string, matchIndex: number, matchLength: number): string {
  return buildHighlightedSnippet(text, matchIndex, matchLength).snippet;
}

/**
 * Rewrites the first plain-text occurrence of `targetTitle` inside `html`
 * into a real [[wikilink]] chip pointing at `targetPageId` — the "Link"
 * action behind the Unlinked Mentions panel. Returns `null` if no match is
 * found (the mention may have been edited away since it was detected).
 *
 * Walks the HTML as a real DOM tree rather than string-matching it
 * directly, so a match that happens to span a tag boundary (e.g. across
 * bold/italic marks) is handled correctly, and an existing chip's own
 * label text is never re-linked. This module only ever runs in a browser
 * or jsdom (never Node/SSR), so `document` is always available. Matching
 * is a case-insensitive substring, the same trade-off `api/search.ts`
 * already makes — not a whole-word match, so a title that's a substring of
 * an unrelated word can also match.
 *
 * `mentionText` is the text to look for, when it is not the title (an alias of
 * the page). The chip always shows the page's title.
 */
export function insertWikilinkForMention(
  html: string,
  targetPageId: string,
  targetTitle: string,
  mentionText: string = targetTitle,
): string | null {
  const needle = mentionText.trim().toLowerCase();
  if (!needle) return null;

  const container = parseHtmlFragment(html);

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let match: { node: Text; index: number } | null = null;
  for (
    let node = walker.nextNode() as Text | null;
    node;
    node = walker.nextNode() as Text | null
  ) {
    if (node.parentElement?.closest("[data-page-link]")) continue; // never re-link a chip's own label
    const index = node.data.toLowerCase().indexOf(needle);
    if (index !== -1) {
      match = { node, index };
      break;
    }
  }
  if (!match) return null;

  const matchedNode = match.node.splitText(match.index);
  matchedNode.splitText(needle.length);
  const chip = document.createElement("span");
  chip.setAttribute("data-page-link", "");
  chip.setAttribute("data-page-id", targetPageId);
  chip.className = "page-link-chip";
  chip.textContent = `↗ ${targetTitle}`;
  matchedNode.replaceWith(chip);

  return container.innerHTML;
}

/**
 * Detects a `[[` or `@` mention trigger ending at the cursor, given the
 * text before it in the current block. `[[` is the primary trigger; `@`
 * is a shorter alias for the exact same insert-a-page-link flow, only
 * recognized at a word boundary (start of text or right after
 * whitespace) so it doesn't fire mid-word or inside an email address.
 * Returns the query typed after the trigger and how many characters
 * (trigger included) to delete once a page is picked — or `null` if
 * neither trigger is currently active.
 */
export function detectMentionTrigger(
  textBeforeCursor: string,
): { query: string; length: number } | null {
  const wikilinkMatch = /\[\[([^[\]]*)$/.exec(textBeforeCursor);
  if (wikilinkMatch) return { query: wikilinkMatch[1], length: wikilinkMatch[0].length };

  const atMatch = /(?:^|\s)(@[^\s@]*)$/.exec(textBeforeCursor);
  if (atMatch) return { query: atMatch[1].slice(1), length: atMatch[1].length };

  return null;
}

function domNodeToMarkdown(node: ChildNode): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const el = node as HTMLElement;
  if (el.hasAttribute("data-page-link")) {
    // Obsidian-style plain-text wikilink — the "↗ " prefix is Loom's own
    // chip label styling, not part of the title.
    const heading = el.getAttribute("data-heading");
    const title = pageLinkTitleOf(el.textContent ?? "", heading);
    const targetBlockId = el.getAttribute("data-target-block");
    // For a block link `data-heading` holds the block's first words, which Markdown cannot use.
    if (el.hasAttribute("data-block-link") && targetBlockId) {
      return `[[${title}^${targetBlockId}]]`;
    }
    return heading ? `[[${title}#${heading.replace(/[[\]]/g, "")}]]` : `[[${title}]]`;
  }

  const inner = Array.from(el.childNodes).map(domNodeToMarkdown).join("");
  switch (el.tagName) {
    case "STRONG":
    case "B":
      return `**${inner}**`;
    case "EM":
    case "I":
      return `*${inner}*`;
    case "CODE":
      return `\`${inner}\``;
    case "S":
    case "STRIKE":
    case "DEL":
      return `~~${inner}~~`;
    case "U":
      // No native Markdown syntax for underline — raw HTML is the
      // standard fallback, and every Markdown renderer worth the name
      // (GitHub, Obsidian, ...) passes inline HTML through untouched.
      return `<u>${inner}</u>`;
    case "BR":
      return "\n";
    default:
      return inner;
  }
}

/**
 * Converts a block's rich-text HTML (the shape Tiptap produces — bold,
 * italic, code, strikethrough, underline, and wikilink chips) into inline
 * Markdown, for exporting a page. Walks a real DOM tree rather than
 * regex-replacing tags, the same approach `insertWikilinkForMention`
 * already uses, so nested marks (bold *and* italic together) come out
 * correctly instead of needing a combinatorial set of regexes.
 */
export function inlineHtmlToMarkdown(html: string): string {
  const container = parseHtmlFragment(html);
  return Array.from(container.childNodes).map(domNodeToMarkdown).join("").trim();
}

/** Ordered top-level (or nested, via parentBlockId) blocks for a page. */
export function getOrderedBlocks(
  blocksById: Record<string, Block>,
  pageId: string,
  parentBlockId: string | null = null,
): Block[] {
  return Object.values(blocksById)
    .filter((b) => b.pageId === pageId && b.parentBlockId === parentBlockId)
    .sort((a, b) => a.order - b.order);
}

/** Every block of a page in reading order: a toggle's children come right after the toggle. */
export function getReadingOrderBlocks(
  blocksById: Record<string, Block>,
  pageId: string,
): Block[] {
  const childrenByParent = new Map<string | null, Block[]>();
  for (const block of Object.values(blocksById)) {
    if (block.pageId !== pageId) continue;
    const siblings = childrenByParent.get(block.parentBlockId) ?? [];
    siblings.push(block);
    childrenByParent.set(block.parentBlockId, siblings);
  }

  const ordered: Block[] = [];
  function walk(parentId: string | null) {
    const siblings = childrenByParent.get(parentId) ?? [];
    for (const block of [...siblings].sort((a, b) => a.order - b.order)) {
      ordered.push(block);
      walk(block.id);
    }
  }
  walk(null);
  return ordered;
}

/** Every descendant id of a block (e.g. a toggle's children) — for cascade delete. */
export function getDescendantBlockIds(
  blocksById: Record<string, Block>,
  blockId: string,
): string[] {
  const result: string[] = [];
  const directChildren = Object.values(blocksById).filter((b) => b.parentBlockId === blockId);
  for (const child of directChildren) {
    result.push(child.id);
    result.push(...getDescendantBlockIds(blocksById, child.id));
  }
  return result;
}

const LIST_TYPES: BlockType[] = ["bulletList", "numberedList", "checklist"];

export type BlockRun =
  { kind: "list"; type: BlockType; blocks: Block[] } | { kind: "single"; block: Block };

/**
 * Groups consecutive same-type list blocks into one run, so BlockList can
 * wrap them in a single <ul>/<ol> instead of one per item — matters for
 * both correct semantics and for markers (1. 2. 3.) rendering right.
 */
export function groupIntoRuns(blocks: Block[]): BlockRun[] {
  const runs: BlockRun[] = [];
  for (const b of blocks) {
    const isListType = LIST_TYPES.includes(b.type);
    const last = runs.at(-1);
    if (isListType && last?.kind === "list" && last.type === b.type) {
      last.blocks.push(b);
    } else if (isListType) {
      runs.push({ kind: "list", type: b.type, blocks: [b] });
    } else {
      runs.push({ kind: "single", block: b });
    }
  }
  return runs;
}
