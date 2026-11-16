import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { MISSING_LINK_CLASS, type MissingLinkHints } from "@/lib/blockLink";

export interface MissingLinkState {
  /** Ids of linked blocks that are no longer on their page. */
  missing: ReadonlySet<string>;
  hints: MissingLinkHints;
}

const EMPTY_STATE: MissingLinkState = {
  missing: new Set(),
  hints: { heading: "", block: "" },
};

const pluginKey = new PluginKey<MissingLinkState>("missingLinkTarget");

/** Tells the editor which linked blocks are gone. Nothing is written to the document. */
export function setMissingLinkTargets(editor: Editor, state: MissingLinkState) {
  editor.view.dispatch(editor.state.tr.setMeta(pluginKey, state));
}

/**
 * Marks the chips whose block no longer exists, with a class and a hint. The chip still opens
 * the page (the link has degraded to a page link), and the stored text is left as it was, so
 * undoing the deletion of the block brings the link back to normal.
 */
export const MissingLinkTarget = Extension.create({
  name: "missingLinkTarget",

  addProseMirrorPlugins() {
    return [
      new Plugin<MissingLinkState>({
        key: pluginKey,
        state: {
          init: () => EMPTY_STATE,
          apply: (transaction, previous) => transaction.getMeta(pluginKey) ?? previous,
        },
        props: {
          decorations: (state) => {
            const { missing, hints } = pluginKey.getState(state) ?? EMPTY_STATE;
            if (missing.size === 0) return null;

            const decorations: Decoration[] = [];
            state.doc.descendants((node, position) => {
              const blockId: unknown = node.attrs.blockId;
              if (node.type.name !== "pageLink" || typeof blockId !== "string") return;
              if (!missing.has(blockId)) return;
              decorations.push(
                Decoration.node(position, position + node.nodeSize, {
                  class: MISSING_LINK_CLASS,
                  title: node.attrs.blockLink ? hints.block : hints.heading,
                }),
              );
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
