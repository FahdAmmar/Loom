import { marked } from "marked";
import type { MarkedToken, Token, Tokens } from "marked";

import { blockLinkHtml } from "@/lib/blockLink";
import { blockLinkLabel } from "@/lib/blocks";
import { parseHtmlFragment } from "@/lib/html";
import { splitBlockLinkTarget, splitWikilinkQuery } from "@/lib/pageLink";
import type { Block, BlockType } from "@/types/entities";

export interface BlockDraft {
  type: BlockType;
  content: Record<string, unknown>;
}

const WIKILINK_PATTERN = /\[\[([^[\]]+)\]\]/g;
/** A line that is only `![[Title]]`: the Markdown export of a page embed. */
const EMBED_LINE_PATTERN = /^!\[\[([^[\]]+)\]\]$/;

/** The block with that id when it is on that page, or `null`. */
export type BlockResolver = (pageId: string, blockId: string) => Block | null;

/** What turning `[[wikilinks]]` into chips needs from the caller, who does the lookups. */
interface LinkResolvers {
  resolveTitle: (title: string) => string | null;
  /** Without it, `[[Page^id]]` becomes a link to the page. */
  resolveBlock?: BlockResolver;
}

/**
 * Every distinct `[[Title]]` mentioned anywhere in a Markdown document,
 * trimmed and deduplicated. Resolved against existing pages — and any
 * that don't match get created — *before* `markdownToBlocks` runs (see
 * `ImportMarkdownDialog`), so the actual conversion can stay a
 * synchronous, side-effect-free lookup rather than creating pages itself
 * mid-parse. `[[Page#Heading]]` counts as the page `Page`: a heading can't
 * be matched to a block before the pages exist. `[[Page^blockId]]` counts as `Page` too.
 */
export function extractWikilinkTitles(markdown: string): string[] {
  const titles = new Set<string>();
  for (const match of markdown.matchAll(WIKILINK_PATTERN)) {
    const typed = match[1].trim();
    const title = (
      splitBlockLinkTarget(typed)?.title ?? splitWikilinkQuery(typed).title
    ).trim();
    if (title) titles.add(title);
  }
  return [...titles];
}

/** The first top-level `# Heading`, if the document starts with one — the
 * exact shape `exportMarkdown.ts` produces. Used as the new page's title
 * instead of a generic "Untitled", and excluded from the resulting blocks
 * so it isn't duplicated as a heading too. */
export function extractTitleFromMarkdown(markdown: string): string | null {
  const tokens = marked.lexer(markdown) as MarkedToken[];
  const first = tokens.find((t) => t.type !== "space");
  if (first?.type === "heading" && first.depth === 1) {
    return inlineTokensToHtmlAsText(first.tokens);
  }
  return null;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** `[[Title^blockId]]` as a chip, when the page is known and the block is on it and has text. */
function blockLinkToHtml(typedTitle: string, links: LinkResolvers): string | null {
  const target = splitBlockLinkTarget(typedTitle);
  const pageId = target && links.resolveTitle(target.title.trim());
  if (!target || !pageId) return null;

  const pageTitle = target.title.trim();
  const block = links.resolveBlock?.(pageId, target.blockId);
  const label = block ? blockLinkLabel(block) : "";
  if (!block || !label) {
    return `<span data-page-link="" data-page-id="${pageId}" class="page-link-chip">↗ ${pageTitle}</span>`;
  }
  return blockLinkHtml({ pageId, pageTitle, blockId: block.id, label });
}

/** Expands any `[[Title]]` inside a run of plain text into a real
 * wikilink chip — the import-side counterpart to `inlineHtmlToMarkdown`'s
 * "chip → [[Title]]" on export. */
function textToHtml(text: string, links: LinkResolvers): string {
  const { resolveTitle } = links;
  return escapeHtml(text).replace(WIKILINK_PATTERN, (_match, rawTitle: string) => {
    const typedTitle = rawTitle.trim();
    // A page whose title contains a `#` or `^` wins over reading it as "heading or block follows".
    const exactId = resolveTitle(typedTitle);
    if (!exactId) {
      const blockLink = blockLinkToHtml(typedTitle, links);
      if (blockLink) return blockLink;
    }
    const title = exactId ? typedTitle : splitWikilinkQuery(typedTitle).title.trim();
    const pageId = exactId ?? resolveTitle(title);
    // Couldn't resolve (shouldn't happen — extractWikilinkTitles + the
    // caller's resolution pass covers every match) — leave as plain text
    // rather than link to nothing.
    if (!pageId) return `[[${typedTitle}]]`;
    return `<span data-page-link="" data-page-id="${pageId}" class="page-link-chip">↗ ${title}</span>`;
  });
}

function inlineTokensToHtml(tokens: Token[], links: LinkResolvers): string {
  return tokens
    .map((raw): string => {
      const token = raw as MarkedToken;
      switch (token.type) {
        case "text":
        case "escape":
          return textToHtml(token.text, links);
        case "strong":
          return `<strong>${inlineTokensToHtml(token.tokens, links)}</strong>`;
        case "em":
          return `<em>${inlineTokensToHtml(token.tokens, links)}</em>`;
        case "codespan":
          return `<code>${escapeHtml(token.text)}</code>`;
        case "del":
          return `<s>${inlineTokensToHtml(token.tokens, links)}</s>`;
        case "link":
          // The editor has no hyperlink mark at all (only wikilinks) —
          // keep the label, drop the URL, rather than inventing support
          // that doesn't exist elsewhere in the app.
          return inlineTokensToHtml(token.tokens, links);
        case "br":
          return "<br>";
        default:
          // Raw inline HTML, footnotes, etc. aren't reconstructed on
          // import (see the feature README) — dropped rather than shown
          // as literal tag text.
          return "";
      }
    })
    .join("");
}

/** Same as `inlineTokensToHtml`, but for the one place a *page title*
 * (plain text, not rich content) needs building from inline tokens. */
function inlineTokensToHtmlAsText(tokens: Token[]): string {
  return tokens.map((t) => ("text" in t ? t.text : "")).join("");
}

/** A list item's real inline content lives one level down: `item.tokens`
 * is a checkbox (task lists only) followed by exactly one wrapping
 * text/paragraph token whose own `.tokens` holds the actual inline
 * content — true for both tight and loose lists. */
function listItemToHtml(item: Tokens.ListItem, links: LinkResolvers): string {
  const contentTokens = item.tokens.filter((t) => t.type !== "checkbox");
  return contentTokens
    .flatMap((t) => ("tokens" in t && t.tokens ? t.tokens : [t]))
    .map((t) => inlineTokensToHtml([t], links))
    .join("");
}

function tableCellText(tokens: Token[], links: LinkResolvers): string {
  const html = inlineTokensToHtml(tokens, links);
  return parseHtmlFragment(html).textContent ?? "";
}

/**
 * `![[Title]]` on a line of its own, as an embed of that page. `![[Title#Heading]]` embeds the
 * whole page, like a heading link does (the heading cannot be matched before the page's blocks
 * exist), and `![[Title^id]]` stays text because an embed shows a page, not one block.
 */
function pageEmbedDraft(text: string, links: LinkResolvers): BlockDraft | null {
  const typed = EMBED_LINE_PATTERN.exec(text.trim())?.[1].trim();
  if (!typed) return null;
  // A page titled "C# Notes" wins over reading it as page "C", heading "Notes".
  const exactId = links.resolveTitle(typed);
  if (!exactId && splitBlockLinkTarget(typed)) return null;
  const pageId = exactId ?? links.resolveTitle(splitWikilinkQuery(typed).title.trim());
  return pageId ? { type: "pageEmbed", content: { pageId } } : null;
}

function blockTokenToDrafts(rawToken: Token, links: LinkResolvers): BlockDraft[] {
  const token = rawToken as MarkedToken;
  switch (token.type) {
    case "heading": {
      const html = inlineTokensToHtml(token.tokens, links);
      const type: BlockType =
        token.depth === 1 ? "heading1" : token.depth === 2 ? "heading2" : "heading3";
      return [{ type, content: { html } }];
    }

    case "paragraph": {
      // A paragraph that's *just* an image renders as Loom's image
      // block; anything else (including text with an image mixed in,
      // which Loom's editor has no inline-image support for either) is a
      // plain paragraph.
      const onlyToken = token.tokens.length === 1 ? token.tokens[0] : null;
      if (onlyToken?.type === "image") {
        return [{ type: "image", content: { url: onlyToken.href, alt: onlyToken.text } }];
      }
      const embed = pageEmbedDraft(token.text, links);
      if (embed) return [embed];
      return [
        {
          type: "paragraph",
          content: { html: inlineTokensToHtml(token.tokens, links) },
        },
      ];
    }

    case "list":
      return token.items.map((item) => {
        const html = listItemToHtml(item, links);
        if (item.task) return { type: "checklist", content: { html, checked: item.checked } };
        return { type: token.ordered ? "numberedList" : "bulletList", content: { html } };
      });

    case "blockquote": {
      // Both a plain quote and a callout export as "> ...", so there's no
      // way to tell them apart on the way back in — this always imports
      // as a quote. Documented in the feature README, not hidden.
      const inner = token.tokens.find((t) => t.type === "paragraph" || t.type === "text");
      const innerTokens = inner && "tokens" in inner && inner.tokens ? inner.tokens : [];
      return [{ type: "quote", content: { html: inlineTokensToHtml(innerTokens, links) } }];
    }

    case "code":
      return [
        { type: "code", content: { code: token.text, language: token.lang || undefined } },
      ];

    case "table": {
      const rows = [
        token.header.map((cell) => tableCellText(cell.tokens, links)),
        ...token.rows.map((row) => row.map((cell) => tableCellText(cell.tokens, links))),
      ];
      return [{ type: "table", content: { rows } }];
    }

    case "hr":
      return [{ type: "divider", content: {} }];

    case "space":
      return [];

    default:
      // Anything not handled above (raw HTML blocks like an exported
      // <details> toggle, footnote definitions, ...) isn't reconstructed
      // — kept as a visible paragraph of its own raw source rather than
      // silently dropped.
      return "raw" in token && token.raw.trim()
        ? [{ type: "paragraph", content: { html: escapeHtml(token.raw.trim()) } }]
        : [];
  }
}

/**
 * Converts a Markdown document into an ordered list of block drafts
 * (type + content — no ids, no pageId, no order; the caller assigns those
 * when actually persisting them via `blocksApi.createBlocks`).
 * `resolveTitle` maps a wikilink's title to a page id — a plain
 * synchronous lookup built by the caller from `extractWikilinkTitles`,
 * not something this function creates pages through itself. `resolveBlock` finds the block
 * behind `[[Title^blockId]]`; without it such a link becomes a link to the page.
 *
 * If the document starts with a top-level heading, it's treated as the
 * page title (see `extractTitleFromMarkdown`) and excluded here so it
 * isn't duplicated as a heading block too.
 */
export function markdownToBlocks(
  markdown: string,
  resolveTitle: (title: string) => string | null,
  resolveBlock?: BlockResolver,
): BlockDraft[] {
  const links: LinkResolvers = { resolveTitle, resolveBlock };
  const tokens = marked.lexer(markdown) as MarkedToken[];
  const firstContentIndex = tokens.findIndex((t) => t.type !== "space");
  const first = firstContentIndex !== -1 ? tokens[firstContentIndex] : null;
  const hasLeadingTitle = first?.type === "heading" && first.depth === 1;

  const contentTokens = hasLeadingTitle ? tokens.slice(firstContentIndex + 1) : tokens;

  return contentTokens.flatMap((token) => blockTokenToDrafts(token, links));
}
