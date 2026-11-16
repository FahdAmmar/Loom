import { sanitizeRichText } from "@/lib/html";

const HAS_PARAGRAPH = /<p[\s>]/;
const TRAILING_BREAK = /<br><\/p>/g;
const EMPTY_PARAGRAPH = /(<p[^>]*>)<\/p>/g;
const GAP_BETWEEN_PARAGRAPHS = /<\/p>\s+<p/g;

/**
 * Safe markup for a block's stored text, shaped like the editor's own output, so a block that
 * is only displayed (no editor mounted yet) takes the same space as one that is being edited.
 *
 * Stored text is usually `<p>…</p>`, but seeds and imports also hold bare inline text; the
 * editor wraps that in a paragraph, so this does too. ProseMirror also draws a `<br>` in an empty
 * paragraph and after a trailing line break: without that, the line would collapse to no height.
 */
export function toStaticBlockHtml(html: string): string {
  const clean = sanitizeRichText(html).trim();
  const paragraphs = HAS_PARAGRAPH.test(clean) ? clean : `<p>${clean}</p>`;
  // Order matters: a paragraph that is only a line break must not be treated as empty afterwards.
  return paragraphs
    .replace(GAP_BETWEEN_PARAGRAPHS, "</p><p")
    .replace(TRAILING_BREAK, "<br><br></p>")
    .replace(EMPTY_PARAGRAPH, "$1<br></p>");
}
