import {
  extractPlainText,
  getOrderedBlocks,
  groupIntoRuns,
  inlineHtmlToMarkdown,
} from "@/lib/blocks";
import { readPageEmbedContent, type PageEmbedContent } from "@/lib/embeds";
import { getOutline, HEADING_LEVELS } from "@/lib/outline";
import type { Block, BoardColumn, Page } from "@/types/entities";

function html(block: Block): string {
  return typeof block.content.html === "string" ? block.content.html : "";
}

function escapeTableCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function tableToMarkdown(block: Block): string {
  const rows = Array.isArray(block.content.rows) ? (block.content.rows as string[][]) : [];
  if (rows.length === 0) return "";
  const [header, ...body] = rows;
  const line = (cells: string[]) => `| ${cells.map(escapeTableCell).join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...body.map(line)].join("\n");
}

function boardToMarkdown(block: Block): string {
  const columns = Array.isArray(block.content.columns)
    ? (block.content.columns as BoardColumn[])
    : [];
  return columns
    .map((column) => {
      const heading = `**${column.icon ? `${column.icon} ` : ""}${column.title}**`;
      const cards = column.cards.map((card) => `- ${card.title || "Untitled card"}`).join("\n");
      return cards ? `${heading}\n${cards}` : heading;
    })
    .join("\n\n");
}

export interface MarkdownOptions {
  /**
   * Write a table-of-contents block as a list of the page's headings. Off by default: re-imported,
   * that list would be plain bullets, so the Markdown file leaves the block out; the HTML export
   * turns it on because a reader of a standalone page has no live block to click.
   */
  tocAsList?: boolean;
  /**
   * Names what a page embed shows, as `Title` or `Title#Heading`. Without it, or for a page it
   * does not know, the embed is written as a note, because the content itself is never copied.
   */
  embedTarget?: (embed: PageEmbedContent) => string | null;
}

const WIKILINK_BRACKETS = /[[\]]/g;

/**
 * An `embedTarget` for the pages and blocks in hand. A heading is named only when its block is
 * among `blocks`; otherwise the embed is written for the whole page, which is still a valid
 * `![[Title]]` that imports back as an embed.
 */
export function createEmbedTargetLabeler(
  pages: Iterable<Pick<Page, "id" | "title">>,
  blocks: Iterable<Block>,
): NonNullable<MarkdownOptions["embedTarget"]> {
  const titles = new Map(Array.from(pages, (page) => [page.id, page.title]));
  const blocksById = new Map(Array.from(blocks, (block) => [block.id, block]));

  return ({ pageId, headingBlockId }) => {
    const title = titles.get(pageId)?.replace(WIKILINK_BRACKETS, "").trim();
    if (!title) return null;
    const heading = headingBlockId ? blocksById.get(headingBlockId) : undefined;
    const headingText =
      heading && heading.pageId === pageId && HEADING_LEVELS[heading.type]
        ? extractPlainText(heading).replace(WIKILINK_BRACKETS, "").trim()
        : "";
    return headingText ? `${title}#${headingText}` : title;
  };
}

const MARKDOWN_SPECIALS = /[\\`*_[\]<>]/g;

function tocToMarkdown(block: Block, allBlocks: Block[]): string {
  const items = getOutline(Object.fromEntries(allBlocks.map((b) => [b.id, b])), block.pageId);
  if (items.length === 0) return "";
  const topLevel = Math.min(...items.map((item) => item.level));
  return items
    .map((item) => {
      const text = item.text.replace(MARKDOWN_SPECIALS, "\\$&");
      return `${"  ".repeat(item.level - topLevel)}- ${text}`;
    })
    .join("\n");
}

/** Renders a "list" run (consecutive bulletList/numberedList/checklist
 * blocks of the same type — see `groupIntoRuns`) as one Markdown list,
 * numbering a numberedList run 1, 2, 3, ... rather than converting each
 * item in isolation. */
function listRunToMarkdown(type: Block["type"], blocks: Block[]): string {
  return blocks
    .map((block, index) => {
      const text = inlineHtmlToMarkdown(html(block));
      if (type === "numberedList") return `${index + 1}. ${text}`;
      if (type === "checklist") return `- [${block.content.checked ? "x" : " "}] ${text}`;
      return `- ${text}`;
    })
    .join("\n");
}

/** Renders one non-list block. `allBlocks` and `indent` exist only for
 * `toggle`, whose children are separate blocks (via `parentBlockId`) that
 * need to be rendered recursively and indented underneath it. */
function singleBlockToMarkdown(
  block: Block,
  allBlocks: Block[],
  indent: string,
  options: MarkdownOptions,
): string {
  switch (block.type) {
    case "paragraph":
      return inlineHtmlToMarkdown(html(block));
    case "heading1":
      return `# ${inlineHtmlToMarkdown(html(block))}`;
    case "heading2":
      return `## ${inlineHtmlToMarkdown(html(block))}`;
    case "heading3":
      return `### ${inlineHtmlToMarkdown(html(block))}`;
    case "quote":
      return `> ${inlineHtmlToMarkdown(html(block))}`;
    case "callout": {
      const icon = typeof block.content.icon === "string" ? block.content.icon : "💡";
      return `> ${icon} ${inlineHtmlToMarkdown(html(block))}`;
    }
    case "divider":
      return "---";
    case "code": {
      const code = typeof block.content.code === "string" ? block.content.code : "";
      const language = typeof block.content.language === "string" ? block.content.language : "";
      return `\`\`\`${language}\n${code}\n\`\`\``;
    }
    case "image": {
      const url = typeof block.content.url === "string" ? block.content.url : "";
      const alt = typeof block.content.alt === "string" ? block.content.alt : "";
      const caption = typeof block.content.caption === "string" ? block.content.caption : "";
      const image = `![${alt}](${url})`;
      return caption ? `${image}\n*${caption}*` : image;
    }
    case "embed": {
      const url = typeof block.content.url === "string" ? block.content.url : "";
      return `[Video](${url})`;
    }
    case "math": {
      const latex = typeof block.content.latex === "string" ? block.content.latex.trim() : "";
      return latex ? `$$\n${latex}\n$$` : "";
    }
    case "table":
      return tableToMarkdown(block);
    case "board":
      return boardToMarkdown(block);
    case "toc":
      return options.tocAsList ? tocToMarkdown(block, allBlocks) : "";
    case "database":
      // A live view of sub-pages, not stored content — nothing to export.
      return "_[Database view — open in Loom to see it]_";
    case "pageEmbed": {
      const target = readPageEmbedContent(block.content);
      const label = target && options.embedTarget?.(target);
      return label ? `![[${label}]]` : "_[Embedded page — open in Loom to see it]_";
    }
    case "toggle": {
      const children = getOrderedBlocks(
        Object.fromEntries(allBlocks.map((b) => [b.id, b])),
        block.pageId,
        block.id,
      );
      const childMarkdown = blocksToMarkdown(children, allBlocks, `${indent}  `, options);
      return [
        "<details>",
        `<summary>${inlineHtmlToMarkdown(html(block))}</summary>`,
        "",
        childMarkdown,
        "",
        "</details>",
      ].join("\n");
    }
    default:
      return inlineHtmlToMarkdown(html(block));
  }
}

/** Renders an ordered list of same-level blocks (siblings) as Markdown,
 * grouping consecutive list items into one list each via `groupIntoRuns`
 * rather than converting block-by-block. */
function blocksToMarkdown(
  blocks: Block[],
  allBlocks: Block[],
  indent: string,
  options: MarkdownOptions,
): string {
  const runs = groupIntoRuns(blocks);
  const rendered = runs.map((run) =>
    run.kind === "list"
      ? listRunToMarkdown(run.type, run.blocks)
      : singleBlockToMarkdown(run.block, allBlocks, indent, options),
  );
  return rendered
    .filter((section) => section !== "")
    .map((section) =>
      indent
        ? section
            .split("\n")
            .map((line) => `${indent}${line}`)
            .join("\n")
        : section,
    )
    .join("\n\n");
}

/** Converts a page's blocks into a standalone Markdown document, with the
 * title as an H1. Wikilinks come out as Obsidian-style `[[Title]]` plain
 * text (see `inlineHtmlToMarkdown`) — re-importing that text elsewhere in
 * Loom turns it back into a real link if a page with that title exists,
 * or creates one (see `features/markdown/importMarkdown.ts`). */
export function pageToMarkdown(
  title: string,
  pageId: string,
  allBlocks: Block[],
  options: MarkdownOptions = {},
): string {
  const topLevel = getOrderedBlocks(
    Object.fromEntries(allBlocks.map((b) => [b.id, b])),
    pageId,
    null,
  );
  const body = blocksToMarkdown(topLevel, allBlocks, "", options);
  return `# ${title}\n\n${body}\n`;
}
