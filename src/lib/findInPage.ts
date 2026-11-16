import { parseHtmlFragment } from "@/lib/html";
import { normalizeForSearch, normalizeWithMap, toOriginalRange } from "@/lib/normalizeText";
import type { Block } from "@/types/entities";

/**
 * Find in page, on the block model (not on the DOM), so it keeps working when a block's editor
 * is not mounted. Offsets are measured in the "find text" of a block, which is what its editor
 * shows: `htmlToFindText` here and `docFindText` in the editor feature must stay in agreement
 * (a test checks that against a real Tiptap editor).
 */

export interface FindOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
}

export const DEFAULT_FIND_OPTIONS: FindOptions = { caseSensitive: false, wholeWord: false };

export interface TextRange {
  start: number;
  end: number;
}

export interface FindMatch extends TextRange {
  blockId: string;
  /** Position of this match among the matches of its own block, starting at 0. */
  occurrence: number;
}

/** Stands for a node that takes one position in the editor but has no text of its own (a wikilink chip). */
export const ATOM_CHAR = "￼";

const WORD_CHAR = /[\p{L}\p{N}\p{M}_]/u;

function isWordChar(char: string): boolean {
  return char !== "" && WORD_CHAR.test(char);
}

function charBefore(text: string, index: number): string {
  if (index <= 0) return "";
  const low = text.charCodeAt(index - 1);
  const isPair = low >= 0xdc00 && low <= 0xdfff && index >= 2;
  return text.slice(isPair ? index - 2 : index - 1, index);
}

function charAt(text: string, index: number): string {
  if (index >= text.length) return "";
  const code = text.codePointAt(index) ?? 0;
  return String.fromCodePoint(code);
}

/**
 * Every non-overlapping match of `query` in `text`, as ranges in the original text. Matching is
 * loose like search: Arabic diacritics, alef forms, accents and digit shapes are folded, so
 * `مدرسة` finds `مَدرَسةٌ`. "Match case" only turns off the lower-casing.
 */
export function findInText(text: string, query: string, options: FindOptions): TextRange[] {
  if (query === "" || text === "") return [];
  const folding = { caseSensitive: options.caseSensitive };
  const needle = normalizeForSearch(query, folding);
  if (needle === "") return [];

  const { text: haystack, map } = normalizeWithMap(text, folding);
  // A query that starts or ends with punctuation has no word edge to check there.
  const checkStart = options.wholeWord && isWordChar(charAt(needle, 0));
  const checkEnd = options.wholeWord && isWordChar(charBefore(needle, needle.length));

  const ranges: TextRange[] = [];
  let from = 0;
  for (;;) {
    const found = haystack.indexOf(needle, from);
    if (found === -1) break;
    const [start, end] = toOriginalRange(map, text.length, found, found + needle.length);
    const startsWord = checkStart && isWordChar(charBefore(text, start));
    const endsWord = checkEnd && isWordChar(charAt(text, end));
    if (end <= start || startsWord || endsWord) {
      // Not a hit here, but one may begin a character later (for example "aa" in "aaa").
      from = found + 1;
      continue;
    }
    ranges.push({ start, end });
    from = found + needle.length;
  }
  return ranges;
}

export interface TextSegment {
  text: string;
  /** Where the piece starts in the text; unique, so it works as a list key. */
  start: number;
  isMatch: boolean;
  isActive: boolean;
}

/**
 * Cuts `text` into pieces, marking the ones that are matches. `ranges` must be in order and not
 * overlap (as `findInText` returns them); `activeStart` is the start of the current match.
 */
export function splitAtRanges(
  text: string,
  ranges: TextRange[],
  activeStart: number | null,
): TextSegment[] {
  const segments: TextSegment[] = [];
  let position = 0;
  for (const { start, end } of ranges) {
    const from = Math.max(start, position);
    const to = Math.min(end, text.length);
    if (to <= from) continue;
    if (from > position) {
      segments.push({
        text: text.slice(position, from),
        start: position,
        isMatch: false,
        isActive: false,
      });
    }
    segments.push({
      text: text.slice(from, to),
      start: from,
      isMatch: true,
      isActive: start === activeStart,
    });
    position = to;
  }
  if (position < text.length) {
    segments.push({
      text: text.slice(position),
      start: position,
      isMatch: false,
      isActive: false,
    });
  }
  return segments;
}

// ---- Text of a block ---------------------------------------------------------------------------

/** Whitespace that ProseMirror's HTML parser collapses (it keeps non-breaking spaces). */
const COLLAPSIBLE_WHITESPACE = /[ \t\r\n\f]+/g;
const LEADING_WHITESPACE = /^[ \t\r\n\f]/;

/** Elements the parser treats as the end of one text block and the start of the next. */
const BLOCK_TAGS = new Set(
  (
    "address article aside blockquote canvas dd div dl dt fieldset figcaption figure footer form " +
    "h1 h2 h3 h4 h5 h6 header hgroup hr li noscript ol output p pre section table tfoot ul"
  ).split(" "),
);
const IGNORED_TAGS = new Set(["head", "noscript", "object", "script", "style", "title"]);

type LastNode = "start" | "text" | "other";

/** Builds the text of one block the way ProseMirror's parser would keep it. */
class FindTextBuilder {
  private paragraphs: string[] = [];
  private current: string | null = null;
  private last: LastNode = "start";

  addText(node: Node) {
    let value = (node.nodeValue ?? "").replace(COLLAPSIBLE_WHITESPACE, " ");
    // Whitespace between blocks belongs to no paragraph.
    if (this.current === null && value.trim() === "") return;
    if (LEADING_WHITESPACE.test(value)) {
      const afterBreak = node.previousSibling?.nodeName === "BR";
      const afterSpace = this.last === "text" && this.current?.endsWith(" ");
      if (this.last === "start" || afterBreak || afterSpace) value = value.slice(1);
    }
    if (value === "") return;
    this.open();
    this.current += value;
    this.last = "text";
  }

  addLeaf(char: string) {
    this.open();
    this.current += char;
    this.last = "other";
  }

  /** An explicit block always makes a paragraph, even an empty one. */
  startBlock() {
    this.close();
    this.current = "";
    this.last = "start";
  }

  close() {
    if (this.current === null) return;
    // The parser trims whitespace at the end of a text block, but only after text.
    const text =
      this.last === "text" ? this.current.replace(/[ \t\r\n\f]+$/, "") : this.current;
    this.paragraphs.push(text);
    this.current = null;
    this.last = "start";
  }

  result(): string {
    this.close();
    return this.paragraphs.join("\n");
  }

  private open() {
    if (this.current === null) {
      this.current = "";
      this.last = "start";
    }
  }
}

function walk(node: Node, builder: FindTextBuilder) {
  if (node.nodeType === Node.TEXT_NODE) {
    builder.addText(node);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const element = node as Element;
  const tag = element.tagName.toLowerCase();
  if (IGNORED_TAGS.has(tag)) return;
  if (tag === "br") {
    builder.addLeaf("\n");
    return;
  }
  if (element.hasAttribute("data-page-link")) {
    builder.addLeaf(ATOM_CHAR);
    return;
  }
  if (BLOCK_TAGS.has(tag)) {
    builder.startBlock();
    for (const child of element.childNodes) walk(child, builder);
    builder.close();
    return;
  }
  for (const child of element.childNodes) walk(child, builder);
}

const MAX_CACHED_TEXTS = 2000;
const textCache = new Map<string, string>();

/**
 * The text of stored rich text as its editor shows it: one character per editor position, a
 * line break as "\n", a wikilink chip as `ATOM_CHAR` (its title is not searched here), and
 * several paragraphs joined by "\n". Cached by the HTML string, since typing in the find field
 * does not change any block.
 */
export function htmlToFindText(html: string): string {
  const cached = textCache.get(html);
  if (cached !== undefined) return cached;

  const builder = new FindTextBuilder();
  for (const child of parseHtmlFragment(html).childNodes) walk(child, builder);
  const text = builder.result();

  if (textCache.size >= MAX_CACHED_TEXTS) textCache.clear();
  textCache.set(html, text);
  return text;
}

/** The text find-in-page searches in a block, or null for blocks it does not search (v1: text, lists, code). */
export function blockFindText(block: Block): string | null {
  const { content } = block;
  if (typeof content.html === "string") return htmlToFindText(content.html);
  if (block.type === "code" && typeof content.code === "string") return content.code;
  return null;
}

/** Blocks of a page in reading order: each block is followed by its children (a toggle's content). */
export function blocksInReadingOrder(
  blocksById: Record<string, Block>,
  pageId: string,
): Block[] {
  const childrenOf = new Map<string | null, Block[]>();
  for (const block of Object.values(blocksById)) {
    if (block.pageId !== pageId) continue;
    const siblings = childrenOf.get(block.parentBlockId) ?? [];
    siblings.push(block);
    childrenOf.set(block.parentBlockId, siblings);
  }

  const ordered: Block[] = [];
  const visit = (parentId: string | null) => {
    const siblings = (childrenOf.get(parentId) ?? []).sort((a, b) => a.order - b.order);
    for (const block of siblings) {
      ordered.push(block);
      visit(block.id);
    }
  };
  visit(null);
  return ordered;
}

/** Every match in the given blocks, in reading order. */
export function findMatches(blocks: Block[], query: string, options: FindOptions): FindMatch[] {
  if (query === "") return [];
  const matches: FindMatch[] = [];
  for (const block of blocks) {
    const text = blockFindText(block);
    if (text === null) continue;
    findInText(text, query, options).forEach((range, occurrence) => {
      matches.push({ blockId: block.id, occurrence, ...range });
    });
  }
  return matches;
}
