import {
  HtmlReplacer,
  normalizeReplacement,
  replaceInBlock,
} from "@/features/editor/replaceInPage";
import {
  blocksInReadingOrder,
  findMatches,
  type FindMatch,
  type TextRange,
} from "@/lib/findInPage";
import { editorHistory, useEditorStore } from "@/stores/useEditorStore";
import { activeMatch, useFindStore } from "@/stores/useFindStore";
import type { Block } from "@/types/entities";

type ContentById = Map<string, Block["content"]>;

function applyContents(contents: ContentById) {
  const { updateBlockContent } = useEditorStore.getState();
  for (const [blockId, content] of contents) updateBlockContent(blockId, content);
}

function rangesByBlock(matches: FindMatch[]): Map<string, TextRange[]> {
  const grouped = new Map<string, TextRange[]>();
  for (const { blockId, start, end } of matches) {
    const ranges = grouped.get(blockId) ?? [];
    ranges.push({ start, end });
    grouped.set(blockId, ranges);
  }
  return grouped;
}

/**
 * Rewrites the blocks and records the change as one undo step. Returns how many matches were replaced.
 * The mounted editors follow on their own: they notice a text they did not write.
 */
function replaceAndRecord(
  matches: FindMatch[],
  replacement: string,
  label: "history.replace" | "history.replaceAll",
) {
  const { blocksById } = useEditorStore.getState();
  const before: ContentById = new Map();
  const after: ContentById = new Map();

  const replacer = new HtmlReplacer();
  try {
    for (const [blockId, ranges] of rangesByBlock(matches)) {
      const block = blocksById[blockId];
      if (!block) continue;
      const next = replaceInBlock(block, ranges, replacement, replacer);
      if (!next) continue;
      before.set(blockId, block.content);
      after.set(blockId, next);
    }
  } finally {
    replacer.destroy();
  }
  if (after.size === 0) return 0;

  applyContents(after);
  // The undo restores whole blocks, so text typed into one of them in between is lost with it,
  // the same trade-off as undoing a block-type change.
  editorHistory.record({
    label,
    undo: async () => applyContents(before),
    redo: async () => applyContents(after),
  });
  return matches.filter((match) => after.has(match.blockId)).length;
}

/** Replaces every match on the page; one ⌘Z brings all of them back. Returns the number replaced. */
export function replaceAllMatches(replacement: string): number {
  const { matches } = useFindStore.getState();
  if (matches.length === 0) return 0;
  return replaceAndRecord(matches, normalizeReplacement(replacement), "history.replaceAll");
}

/**
 * Replaces the active match and moves on to the next one after it (wrapping at the end of the
 * page). Looking only past the inserted text keeps a replacement that contains the query (for
 * example "a" → "aa") from being found again straight away. Returns false when nothing was done.
 */
export function replaceActiveMatch(replacement: string): boolean {
  const find = useFindStore.getState();
  const match = activeMatch(find);
  if (!match || find.pageId === null) return false;

  const text = normalizeReplacement(replacement);
  if (replaceAndRecord([match], text, "history.replace") === 0) return false;

  const blocks = blocksInReadingOrder(useEditorStore.getState().blocksById, find.pageId);
  const position = new Map(blocks.map((block, index) => [block.id, index]));
  const here = position.get(match.blockId) ?? 0;
  const resumeAt = match.start + text.length;

  const matches = findMatches(blocks, find.query, find.options);
  const next = matches.findIndex((candidate) => {
    const where = position.get(candidate.blockId) ?? 0;
    return where > here || (where === here && candidate.start >= resumeAt);
  });
  useFindStore.getState().setMatches(matches, next === -1 ? 0 : next);
  useFindStore.getState().requestScroll();
  return true;
}
