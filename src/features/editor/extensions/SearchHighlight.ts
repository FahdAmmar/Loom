import { Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { findRangesToDocRanges } from "@/features/editor/findTextOffsets";
import { activeMatch, matchesInBlock, useFindStore } from "@/stores/useFindStore";

export interface SearchHighlightOptions {
  /** The block this editor belongs to: its matches are the ones drawn here. */
  blockId: string;
}

const pluginKey = new PluginKey<DecorationSet>("searchHighlight");

function buildDecorations(doc: ProseMirrorNode, blockId: string): DecorationSet {
  const state = useFindStore.getState();
  const matches = matchesInBlock(state.matches, blockId);
  if (matches.length === 0) return DecorationSet.empty;

  const active = activeMatch(state);
  const ranges = findRangesToDocRanges(doc, matches);
  const decorations: Decoration[] = [];
  matches.forEach((match, index) => {
    const range = ranges[index];
    if (!range) return;
    // The active match also gets an outline and underline in CSS: colour alone is not enough.
    const className = match === active ? "find-match find-match-active" : "find-match";
    decorations.push(Decoration.inline(range.from, range.to, { class: className }));
  });
  return DecorationSet.create(doc, decorations);
}

/** Where the active match sits in this block, or -1 when it is in another block. */
function activeStartIn(blockId: string): number {
  const active = activeMatch(useFindStore.getState());
  return active?.blockId === blockId ? active.start : -1;
}

/**
 * Draws the find-in-page matches of one block as inline decorations. Matches come from
 * `useFindStore` (computed on the block model), so nothing is stored in the document.
 */
export const SearchHighlight = Extension.create<SearchHighlightOptions>({
  name: "searchHighlight",

  addOptions() {
    return { blockId: "" };
  },

  addProseMirrorPlugins() {
    const { blockId } = this.options;

    return [
      new Plugin<DecorationSet>({
        key: pluginKey,
        state: {
          init: (_config, state) => buildDecorations(state.doc, blockId),
          apply: (transaction, previous, _oldState, newState) => {
            if (transaction.getMeta(pluginKey)) return buildDecorations(newState.doc, blockId);
            // While typing, follow the text; the store sends fresh matches right after.
            if (transaction.docChanged)
              return previous.map(transaction.mapping, transaction.doc);
            return previous;
          },
        },
        props: {
          decorations: (state) => pluginKey.getState(state),
        },
        view: (view) => {
          const unsubscribe = useFindStore.subscribe((state, before) => {
            const matchesChanged =
              matchesInBlock(state.matches, blockId) !==
              matchesInBlock(before.matches, blockId);
            const activeChanged =
              activeMatch(state)?.blockId === blockId ||
              activeMatch(before)?.blockId === blockId
                ? activeStartIn(blockId) !== beforeActiveStart(before, blockId)
                : false;
            if (!matchesChanged && !activeChanged) return;
            view.dispatch(view.state.tr.setMeta(pluginKey, true));
          });
          return { destroy: unsubscribe };
        },
      }),
    ];
  },
});

function beforeActiveStart(before: Parameters<typeof activeMatch>[0], blockId: string): number {
  const active = activeMatch(before);
  return active?.blockId === blockId ? active.start : -1;
}
