import { extractPlainText } from "@/lib/blocks";
import type { Block, BlockType } from "@/types/entities";

/** Average adult silent-reading speed; the usual figure for estimates of this kind. */
export const WORDS_PER_MINUTE = 200;

/** Source text, not prose: nobody reads LaTeX or code at reading speed, so they are not counted. */
const UNCOUNTED_BLOCK_TYPES = new Set<BlockType>(["code", "math"]);

const segmenters = new Map<string, Intl.Segmenter>();

function getSegmenter(locale: string): Intl.Segmenter | null {
  // Looked up on every call (not once at load) so a runtime without it falls back cleanly.
  if (typeof Intl.Segmenter !== "function") return null;
  let segmenter = segmenters.get(locale);
  if (!segmenter) {
    segmenter = new Intl.Segmenter(locale, { granularity: "word" });
    segmenters.set(locale, segmenter);
  }
  return segmenter;
}

/**
 * Words in a text. `Intl.Segmenter` follows Unicode word boundaries, so Arabic with its
 * punctuation (، ؟ «») and mixed Arabic/Latin text count correctly where splitting on spaces would
 * count a lone "-" or "،" as a word. Without `Intl.Segmenter` it falls back to whitespace.
 */
export function countWords(text: string, locale: string): number {
  const segmenter = getSegmenter(locale);
  if (!segmenter) return text.match(/\S+/g)?.length ?? 0;
  let count = 0;
  for (const part of segmenter.segment(text)) {
    if (part.isWordLike) count += 1;
  }
  return count;
}

/** Minutes to read `words`, rounded up, and never below one. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** Words on one page, counted from its blocks; derived on demand and never stored. */
export function countPageWords(
  blocksById: Record<string, Block>,
  pageId: string,
  locale: string,
): number {
  let words = 0;
  for (const block of Object.values(blocksById)) {
    if (block.pageId !== pageId || UNCOUNTED_BLOCK_TYPES.has(block.type)) continue;
    words += countWords(extractPlainText(block), locale);
  }
  return words;
}
