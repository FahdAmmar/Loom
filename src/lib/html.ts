import DOMPurify from "dompurify";

// Only what the editor itself can produce: marks, line breaks, and wikilink chips. A chip's
// `data-target-block` is deliberately not `data-block-id`, which `findBlockElement` looks up to
// find the block rows of the page.
const ALLOWED_TAGS = ["p", "br", "strong", "b", "em", "i", "u", "s", "code", "mark", "span"];
const ALLOWED_ATTR = [
  "class",
  "data-page-link",
  "data-page-id",
  "data-target-block",
  "data-heading",
  "data-block-link",
  "data-color",
];
// DOMPurify lets any `data-*` through whatever ALLOWED_ATTR says, so the two that the page looks
// blocks up and flashes them by are refused by name.
const FORBID_ATTR = ["data-block-id", "data-flash"];

/** Parses into an inert document, so nothing loads or runs (unlike `innerHTML` on a detached node). */
export function parseHtmlFragment(html: string): HTMLElement {
  return new DOMParser().parseFromString(html, "text/html").body;
}

/** Stored rich text can come from a restored backup, so sanitize before rendering it as HTML. */
export function sanitizeRichText(html: string): string {
  return DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, FORBID_ATTR });
}
