import { extractBlockLinkTargetsFromHtml } from "@/lib/blocks";
import { parseHtmlFragment } from "@/lib/html";
import { pageLinkLabel } from "@/lib/pageLink";
import type { Block } from "@/types/entities";

/** The class of a chip whose block is gone (styled in `index.css`). */
export const MISSING_LINK_CLASS = "page-link-chip--missing";

/** What a chip says when its block is gone, by what it points at. Already translated. */
export interface MissingLinkHints {
  heading: string;
  block: string;
}

export interface BlockLinkTarget {
  pageId: string;
  pageTitle: string;
  blockId: string;
  /** The first words of the block (or its type name when it has no text): a snapshot, like the title. */
  label: string;
}

/** The plain-text form of a block link, as the Markdown export writes it. */
export function blockLinkText({ pageTitle, blockId }: BlockLinkTarget): string {
  return `[[${pageTitle.replace(/[[\]]/g, "")}^${blockId}]]`;
}

/**
 * The chip the editor pastes for a block link: the same markup the `pageLink` node renders, built
 * through the DOM so a title or label with quotes or `<` is escaped correctly.
 */
export function blockLinkHtml({ pageId, pageTitle, blockId, label }: BlockLinkTarget): string {
  const chip = document.createElement("span");
  chip.setAttribute("data-page-link", "");
  chip.setAttribute("data-page-id", pageId);
  chip.setAttribute("data-target-block", blockId);
  chip.setAttribute("data-heading", label);
  chip.setAttribute("data-block-link", "");
  chip.className = "page-link-chip";
  chip.textContent = pageLinkLabel(pageTitle, label);
  return chip.outerHTML;
}

/** Every block that some chip in `blocks` points at, grouped by the page it is on. */
export function collectBlockLinkTargets(blocks: Iterable<Block>): Map<string, Set<string>> {
  const targets = new Map<string, Set<string>>();
  for (const block of blocks) {
    const html = typeof block.content.html === "string" ? block.content.html : "";
    for (const { pageId, blockId } of extractBlockLinkTargetsFromHtml(html)) {
      const blockIds = targets.get(pageId) ?? new Set<string>();
      blockIds.add(blockId);
      targets.set(pageId, blockIds);
    }
  }
  return targets;
}

/**
 * Marks, in a block's sanitized HTML, the chips whose block is gone: the same class and hint the
 * editor's `MissingLinkTarget` gives a live chip, for blocks that are drawn without an editor.
 * Returns `html` itself when there is nothing to mark.
 */
export function markMissingLinkTargets(
  html: string,
  missing: ReadonlySet<string>,
  hints: MissingLinkHints,
): string {
  if (missing.size === 0 || !html.includes("data-target-block")) return html;
  const container = parseHtmlFragment(html);
  let hasMarked = false;
  for (const chip of container.querySelectorAll("[data-page-link][data-target-block]")) {
    const blockId = chip.getAttribute("data-target-block");
    if (!blockId || !missing.has(blockId)) continue;
    chip.classList.add(MISSING_LINK_CLASS);
    chip.setAttribute(
      "title",
      chip.hasAttribute("data-block-link") ? hints.block : hints.heading,
    );
    hasMarked = true;
  }
  return hasMarked ? container.innerHTML : html;
}

/**
 * The ids of linked blocks that are not on their page. `existingBlockIds` says which blocks each
 * page has; a page missing from it is unknown, so its links are not judged.
 */
export function findMissingBlockIds(
  targets: ReadonlyMap<string, ReadonlySet<string>>,
  existingBlockIds: ReadonlyMap<string, ReadonlySet<string>>,
): Set<string> {
  const missing = new Set<string>();
  for (const [pageId, blockIds] of targets) {
    const existing = existingBlockIds.get(pageId);
    if (!existing) continue;
    for (const blockId of blockIds) if (!existing.has(blockId)) missing.add(blockId);
  }
  return missing;
}
