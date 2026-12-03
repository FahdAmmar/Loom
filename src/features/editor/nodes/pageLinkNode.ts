import { mergeAttributes, Node } from "@tiptap/core";

import { pageLinkLabel, pageLinkTitleOf } from "@/lib/pageLink";
import { WORKSPACE_ID } from "@/lib/workspace";

/** The query parameter that carries the block a link points at (read by `useScrollToBlock`). */
export const BLOCK_QUERY_PARAM = "block";

/** Where a wikilink chip leads: used by the live editor and by text drawn without one. */
export function pageLinkPath(pageId: string, blockId?: string | null): string {
  const path = `/w/${WORKSPACE_ID}/p/${encodeURIComponent(pageId)}`;
  return blockId ? `${path}?${BLOCK_QUERY_PARAM}=${encodeURIComponent(blockId)}` : path;
}

export interface PageLinkAttrs {
  pageId: string;
  title: string;
  /** The block the link points at inside the page; its id outlives edits to the block's text. */
  blockId?: string | null;
  /**
   * What is shown after the page title, taken when the link was made: the heading's text, or the
   * first words of a block. A snapshot, like `title`.
   */
  heading?: string | null;
  /** The link is to a block that is not a heading, so Markdown writes it as `[[Title^id]]`. */
  blockLink?: boolean;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageLink: {
      insertPageLink: (attrs: PageLinkAttrs) => ReturnType;
    };
  }
}

export const PageLinkNode = Node.create({
  name: "pageLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      pageId: { default: null },
      title: { default: "" },
      blockId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-target-block"),
        renderHTML: (attrs) => (attrs.blockId ? { "data-target-block": attrs.blockId } : {}),
      },
      heading: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-heading"),
        renderHTML: (attrs) => (attrs.heading ? { "data-heading": attrs.heading } : {}),
      },
      blockLink: {
        default: false,
        parseHTML: (el) => el.hasAttribute("data-block-link"),
        renderHTML: (attrs) => (attrs.blockLink ? { "data-block-link": "" } : {}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span[data-page-link]",
        getAttrs: (dom) => {
          const el = dom as HTMLElement;
          return {
            pageId: el.getAttribute("data-page-id"),
            title: pageLinkTitleOf(el.textContent ?? "", el.getAttribute("data-heading")),
          };
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-page-link": "",
        "data-page-id": node.attrs.pageId,
        class: "page-link-chip",
      }),
      pageLinkLabel(node.attrs.title, node.attrs.heading),
    ];
  },

  addCommands() {
    return {
      insertPageLink:
        (attrs: PageLinkAttrs) =>
        ({ chain }) =>
          chain().insertContent({ type: this.name, attrs }).insertContent(" ").run(),
    };
  },
});
