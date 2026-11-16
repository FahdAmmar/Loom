import Fuse, { type FuseResultMatch } from "fuse.js";

import { buildHighlightedSnippet, extractPlainText } from "@/lib/blocks";
import { normalizeForSearch, normalizeWithMap, toOriginalRange } from "@/lib/normalizeText";
import type { Block, Page, PageTag, Tag } from "@/types/entities";

type PageRef = Pick<Page, "id" | "title" | "icon">;

export interface SearchResult {
  page: PageRef;
  matchType: "title" | "tag" | "content";
  /** Short excerpt around the match, only set for content matches. */
  snippet?: string;
  /** The tag that matched, only set for tag matches. */
  tagName?: string;
  /** The alias that matched, only set when a page was found by an alias. Its
   * `matchType` stays "title": an alias is another name for the page. */
  aliasName?: string;
  /** Where to highlight the match: an index range into `page.title` for a
   * title match, or into `snippet` for a content one. Undefined for a tag or
   * alias match — that name is shown separately rather than in the title. */
  highlightStart?: number;
  highlightEnd?: number;
}

export interface SearchIndexInput {
  pages: readonly Page[];
  blocks: readonly Block[];
  tags: readonly Tag[];
  pageTags: readonly PageTag[];
}

// Fuse searches the folded `*Norm` field; the original text is kept next to it
// because highlights and snippets are shown from the text the person wrote.
interface TitleDoc {
  page: PageRef;
  /** The folded page title, or the folded alias when `aliasName` is set. */
  titleNorm: string;
  aliasName?: string;
}

interface ContentDoc {
  page: PageRef;
  text: string;
  textNorm: string;
}

interface TagEntry {
  page: PageRef;
  tagName: string;
  /** Folded once at build time so a query never re-folds every tag. */
  key: string;
}

/** Opaque: built by `buildSearchIndex`, read by `querySearchIndex`. The `page`
 * objects inside are shared with every result and frozen, so a caller cannot
 * corrupt a cached index by editing a result. */
export interface SearchIndex {
  titles: Fuse<TitleDoc>;
  contents: Fuse<ContentDoc>;
  tags: readonly TagEntry[];
}

const MAX_RESULTS = 20;

const FUSE_OPTIONS = {
  includeScore: true,
  includeMatches: true,
  threshold: 0.35, // 0 = exact match only, 1 = match anything — 0.35 tolerates a typo or two
  minMatchCharLength: 2,
  // By default Fuse scores a match by its distance from the start of the text, so a word
  // after roughly the first 35 characters of a block counts as a mismatch and is not found.
  ignoreLocation: true,
} as const;

interface BlockText {
  text: string;
  folded: string;
}

/** Plain and folded text per block, kept for as long as the block object lives.
 * Blocks are replaced, never edited in place (`updateBlock` stores a new
 * object), so an edit simply misses the cache — while the thousands of
 * untouched blocks are not re-parsed and re-folded every time the index is rebuilt. */
const blockTextCache = new WeakMap<Block, BlockText>();

function blockTextOf(block: Block): BlockText {
  let entry = blockTextCache.get(block);
  if (entry === undefined) {
    const text = extractPlainText(block);
    entry = { text, folded: normalizeForSearch(text) };
    blockTextCache.set(block, entry);
  }
  return entry;
}

/** Indexes the live (not trashed) pages: their titles, aliases, body text and tags. */
export function buildSearchIndex({
  pages,
  blocks,
  tags,
  pageTags,
}: SearchIndexInput): SearchIndex {
  const livePages = new Map<string, PageRef>();
  for (const { id, title, icon, deletedAt } of pages) {
    if (!deletedAt) livePages.set(id, Object.freeze({ id, title, icon }));
  }

  const contentDocs: ContentDoc[] = [];
  for (const block of blocks) {
    const page = livePages.get(block.pageId);
    if (!page) continue;
    const { text, folded } = blockTextOf(block);
    // A block of nothing but marks (a lone tatweel, say) folds to nothing and cannot match.
    if (folded) contentDocs.push({ page, text, textNorm: folded });
  }

  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));
  const tagEntries: TagEntry[] = [];
  for (const { pageId, tagId } of pageTags) {
    const page = livePages.get(pageId);
    const tagName = tagNames.get(tagId);
    if (page && tagName !== undefined) {
      tagEntries.push({ page, tagName, key: normalizeForSearch(tagName) });
    }
  }

  // An alias is one more title document for the same page.
  const titleDocs: TitleDoc[] = [];
  for (const { id, aliases } of pages) {
    const page = livePages.get(id);
    if (!page) continue;
    titleDocs.push({ page, titleNorm: normalizeForSearch(page.title) });
    for (const aliasName of aliases ?? []) {
      const titleNorm = normalizeForSearch(aliasName);
      if (titleNorm) titleDocs.push({ page, titleNorm, aliasName });
    }
  }

  return {
    titles: new Fuse(titleDocs, { ...FUSE_OPTIONS, keys: ["titleNorm"] }),
    contents: new Fuse(contentDocs, { ...FUSE_OPTIONS, keys: ["textNorm"] }),
    tags: tagEntries,
  };
}

/** The `[start, end)` range Fuse matched in the folded text, or
 * `[0, fallbackLength)` when it reports none (a fuzzy hit need not contain a
 * literal substring). */
function matchRange(
  match: FuseResultMatch | undefined,
  fallbackLength: number,
): [number, number] {
  const range = match?.indices[0];
  return range ? [range[0], range[1] + 1] : [0, fallbackLength];
}

/** The same range, as offsets into the text the person wrote. The map is built
 * here, for a result being returned, rather than for every indexed document. */
function toOriginal(original: string, [start, end]: [number, number]): [number, number] {
  return toOriginalRange(normalizeWithMap(original).map, original.length, start, end);
}

// Each matcher below adds the pages it reports to `seen`, so a page appears
// once, under its best match type, and appends to `out` until it holds
// `MAX_RESULTS` — any further work would only be thrown away.

function matchTitles(
  { titles }: SearchIndex,
  needle: string,
  seen: Set<string>,
  out: SearchResult[],
): void {
  for (const { item, matches } of titles.search(needle)) {
    if (out.length >= MAX_RESULTS) return;
    // A page with a title and an alias that both match is listed once, under the better score.
    if (seen.has(item.page.id)) continue;
    seen.add(item.page.id);
    if (item.aliasName !== undefined) {
      out.push({ page: item.page, matchType: "title", aliasName: item.aliasName });
      continue;
    }
    const [start, end] = toOriginal(
      item.page.title,
      matchRange(matches?.[0], item.titleNorm.length),
    );
    out.push({ page: item.page, matchType: "title", highlightStart: start, highlightEnd: end });
  }
}

/** "#guide" is read as "the tag guide" — a leading # is what people type when
 * they mean a tag, so it shouldn't also have to appear in the tag's own name.
 * One tag per page is enough to surface it. */
function matchTags(
  { tags }: SearchIndex,
  needle: string,
  seen: Set<string>,
  out: SearchResult[],
): void {
  const wanted = needle.startsWith("#") ? needle.slice(1).trim() : needle;
  if (!wanted) return;

  for (const { page, tagName, key } of tags) {
    if (out.length >= MAX_RESULTS) return;
    if (seen.has(page.id) || !key.includes(wanted)) continue;
    seen.add(page.id);
    out.push({ page, matchType: "tag", tagName });
  }
}

/** Fuse results are score-sorted, so the first block seen for a page is its best. */
function matchContent(
  { contents }: SearchIndex,
  needle: string,
  seen: Set<string>,
  out: SearchResult[],
): void {
  for (const { item, matches } of contents.search(needle)) {
    if (out.length >= MAX_RESULTS) return;
    if (seen.has(item.page.id)) continue;
    seen.add(item.page.id);
    const [start, end] = toOriginal(item.text, matchRange(matches?.[0], needle.length));
    const { snippet, matchStart } = buildHighlightedSnippet(item.text, start, end - start);
    out.push({
      page: item.page,
      matchType: "content",
      snippet,
      highlightStart: matchStart,
      highlightEnd: matchStart + (end - start),
    });
  }
}

/** Title matches first, then tag matches, then body-text matches; at most
 * `MAX_RESULTS`, one per page. Matching is on folded text (see `normalizeText`),
 * so case, accents, Arabic diacritics and spelling variants do not matter. */
export function querySearchIndex(index: SearchIndex, query: string): SearchResult[] {
  const needle = normalizeForSearch(query.trim());
  if (!needle) return [];

  // The matchers run in order over one shared `seen` set, which is what ranks
  // title above tag above content.
  const seen = new Set<string>();
  const results: SearchResult[] = [];
  matchTitles(index, needle, seen, results);
  matchTags(index, needle, seen, results);
  matchContent(index, needle, seen, results);
  return results;
}
