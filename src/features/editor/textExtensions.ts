import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

import { Highlight } from "@/features/editor/extensions/Highlight";
import { PageLinkNode } from "@/features/editor/nodes/pageLinkNode";

/**
 * The schema of a block's text. One list, used by the live editor and by the headless editor that
 * rewrites unmounted blocks, so both always agree on what a document can contain.
 *
 * Headings, lists, quotes and code are not Tiptap nodes here: each block is its own small
 * document, and the app's block type already says what it is.
 */
export function createTextExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      blockquote: false,
      codeBlock: false,
      horizontalRule: false,
    }),
    PageLinkNode,
    Highlight,
  ];
}
