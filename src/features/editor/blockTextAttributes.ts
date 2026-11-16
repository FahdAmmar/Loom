import type { BlockType } from "@/types/entities";

// Headings here are Tiptap "paragraph" nodes wearing Tailwind classes, not
// real <h1>-<h6> elements — Heading is disabled in the text extensions
// because each block is its own independent Tiptap document with no
// concept of "this document's h1 vs h2," and the app's own BlockType
// already carries that meaning. Without something conveying heading
// semantics, a screen reader has no way to navigate this page by heading
// at all. `role="heading"` + `aria-level` gets that back without needing
// to restructure how blocks render.
const HEADING_LEVELS: Partial<Record<BlockType, number>> = {
  heading1: 1,
  heading2: 2,
  heading3: 3,
};

/** Only heading1/2/3 map to anything — every other type has no heading role. */
export function headingLevelOf(blockType: BlockType | undefined): number | undefined {
  return blockType ? HEADING_LEVELS[blockType] : undefined;
}

interface BlockTextAttributesInput {
  isEmpty: boolean;
  /** Name announced while the block is empty (its placeholder, as a rule). */
  emptyLabel: string;
  /** Name of a block that has text but is not a heading. */
  contentLabel: string;
  headingLevel: number | undefined;
}

/**
 * The attributes of a block's text element, shared by the live editor and by the static text
 * shown before an editor exists, so assistive technology meets the same element either way.
 *
 * A heading is named by its own text, so it carries an `aria-label` only while empty: an
 * unconditional label always wins over the content, and a screen reader would announce the
 * placeholder ("Heading 1") forever instead of the heading. Every other block is a text box, which
 * is never named by its content, so it keeps a label (WCAG 4.1.2) and its text is read as the value.
 */
export function blockTextAttributes({
  isEmpty,
  emptyLabel,
  contentLabel,
  headingLevel,
}: BlockTextAttributesInput): Record<string, string> {
  const label = isEmpty ? emptyLabel : headingLevel ? undefined : contentLabel;
  return {
    class: "outline-none",
    dir: "auto",
    ...(label ? { "aria-label": label } : {}),
    ...(headingLevel ? { role: "heading", "aria-level": String(headingLevel) } : {}),
  };
}
