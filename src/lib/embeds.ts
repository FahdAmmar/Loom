import { extractPageLinkIdsFromHtml, getReadingOrderBlocks } from "@/lib/blocks";
import { HEADING_LEVELS } from "@/lib/outline";
import type { Block } from "@/types/entities";

/** Embeds that may sit inside each other: a page in a page is level 1, one more is level 2. */
export const MAX_EMBED_DEPTH = 2;

/** Longer sources are cut here, so one huge page cannot freeze the page that embeds it. */
export const MAX_EMBEDDED_BLOCKS = 200;

/** What a `pageEmbed` block stores. The content of the page is never copied. */
export interface PageEmbedContent {
  pageId: string;
  /** Set when only one heading section of the page is shown. */
  headingBlockId?: string;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** The target of a page embed, or `null` while none is chosen (or a damaged backup lost it). */
export function readPageEmbedContent(content: Block["content"]): PageEmbedContent | null {
  const pageId = nonEmptyString(content.pageId);
  if (!pageId) return null;
  if (content.headingBlockId === undefined || content.headingBlockId === null)
    return { pageId };
  // A heading that was chosen but cannot be read (damaged backup) must not widen to the whole page.
  const headingBlockId = nonEmptyString(content.headingBlockId);
  return headingBlockId ? { pageId, headingBlockId } : null;
}

/**
 * Every page a block links to: the chips in its text, or the page an embed shows. The graph and
 * the backlinks read these edges, so an embed counts as a link to its page.
 */
export function getLinkedPageIds(block: Pick<Block, "type" | "content">): string[] {
  if (block.type === "pageEmbed") {
    const target = readPageEmbedContent(block.content);
    return target ? [target.pageId] : [];
  }
  const html = block.content.html;
  return typeof html === "string" ? extractPageLinkIdsFromHtml(html) : [];
}

/**
 * The blocks an embed shows, in reading order (a toggle's children follow the toggle). The whole
 * page, or, with `headingBlockId`, that heading and everything after it up to the next heading of
 * the same or a higher level. `null` when that block is not a heading of this page, so the caller
 * can say so instead of showing the wrong content.
 */
export function getEmbeddedBlocks(
  blocksById: Record<string, Block>,
  pageId: string,
  headingBlockId?: string,
): Block[] | null {
  const ordered = getReadingOrderBlocks(blocksById, pageId);
  if (!headingBlockId) return ordered;

  const start = ordered.findIndex((block) => block.id === headingBlockId);
  const level = start === -1 ? undefined : HEADING_LEVELS[ordered[start].type];
  if (!level) return null;

  const next = ordered.findIndex((block, index) => {
    const nextLevel = HEADING_LEVELS[block.type];
    return index > start && nextLevel !== undefined && nextLevel <= level;
  });
  return ordered.slice(start, next === -1 ? undefined : next);
}

/** How deep each block sits in toggles, relative to the shallowest block shown. */
export function getEmbeddedNesting(
  blocks: readonly Block[],
  blocksById: Record<string, Block>,
): Map<string, number> {
  const absolute = new Map<string, number>();
  for (const block of blocks) {
    let depth = 0;
    let parentId = block.parentBlockId;
    // The step count is a bound, so a damaged backup with a parent loop cannot hang this.
    for (let step = 0; parentId && step < blocks.length + 1; step += 1) {
      depth += 1;
      parentId = blocksById[parentId]?.parentBlockId ?? null;
    }
    absolute.set(block.id, depth);
  }
  // A loop, not `Math.min(...values)`: spreading a very large page would overflow the call stack.
  let shallowest = Infinity;
  for (const depth of absolute.values()) shallowest = Math.min(shallowest, depth);
  return new Map([...absolute].map(([id, depth]) => [id, depth - shallowest]));
}

export type EmbedBlocker = "cycle" | "tooDeep";

/**
 * Why an embed of `targetPageId` must not be drawn. `ancestors` are the pages whose content is on
 * the way down to this embed, outermost first: the page being edited, then each embedded page.
 * A page that is already on the way down would draw itself again forever; beyond
 * `MAX_EMBED_DEPTH` embeds inside embeds the reader gets a link instead.
 */
export function getEmbedBlocker(
  ancestors: readonly string[],
  targetPageId: string,
): EmbedBlocker | null {
  if (ancestors.includes(targetPageId)) return "cycle";
  if (ancestors.length - 1 >= MAX_EMBED_DEPTH) return "tooDeep";
  return null;
}
