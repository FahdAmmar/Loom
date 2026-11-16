import { matchesTitleOrAlias } from "@/lib/aliases";
import { blockLinkLabel, extractPlainText } from "@/lib/blocks";
import { normalizeForSearch } from "@/lib/normalizeText";
import type { OutlineItem } from "@/lib/outline";
import type { Block } from "@/types/entities";

export const WIKILINK_SUGGESTION_LIMIT = 8;

/** Pages whose title or alias contains what was typed after `[[` or `@`. Both
 * sides are folded, so `مدرسه` finds `المَدرَسة` and `cafe` finds `Café`. */
export function suggestWikilinkPages<T extends { title: string; aliases?: string[] }>(
  pages: Iterable<T>,
  query: string,
  limit = WIKILINK_SUGGESTION_LIMIT,
): T[] {
  const matches: T[] = [];
  for (const page of pages) {
    if (matchesTitleOrAlias(page, query)) matches.push(page);
    if (matches.length === limit) break;
  }
  return matches;
}

export const HEADING_SUGGESTION_LIMIT = 30;

/** Headings whose text contains what was typed after `#`, in page order. Folded like page
 * titles, so Arabic spelling variants and Latin accents still match. */
export function suggestHeadings(
  items: readonly OutlineItem[],
  query: string,
  limit = HEADING_SUGGESTION_LIMIT,
): OutlineItem[] {
  const needle = normalizeForSearch(query.trim());
  const matches = items.filter((item) => normalizeForSearch(item.text).includes(needle));
  return matches.slice(0, limit);
}

/**
 * The page a `[[Title#` or `[[Title^` link is about: the one whose title or alias equals what
 * was typed, or else the first page that contains it, so `[[Get#` already finds "Getting started".
 */
export function findLinkTargetPage<T extends { title: string; aliases?: string[] }>(
  pages: readonly T[],
  titleQuery: string,
): T | null {
  const needle = normalizeForSearch(titleQuery.trim());
  const isExact = (page: T) =>
    [page.title, ...(page.aliases ?? [])].some(
      (name) => normalizeForSearch(name.trim()) === needle,
    );
  return pages.find(isExact) ?? suggestWikilinkPages(pages, titleQuery, 1)[0] ?? null;
}

export interface BlockSuggestion {
  blockId: string;
  /** The first words of the block, for the menu row and the chip. */
  label: string;
  type: Block["type"];
}

/**
 * Blocks whose text contains what was typed after `^`, in page order, capped at `limit`. The
 * whole text is searched (the row shows only the first words), folded like page titles. Blocks
 * with no text are left out: there is nothing to pick them by.
 */
export function suggestBlocks(
  blocks: readonly Block[],
  query: string,
  limit = WIKILINK_SUGGESTION_LIMIT,
): BlockSuggestion[] {
  const needle = normalizeForSearch(query.trim());
  const matches: BlockSuggestion[] = [];
  for (const block of blocks) {
    const label = blockLinkLabel(block);
    if (!label || !normalizeForSearch(extractPlainText(block)).includes(needle)) continue;
    matches.push({ blockId: block.id, label, type: block.type });
    if (matches.length === limit) break;
  }
  return matches;
}
