import { useEffect, useState } from "react";

import { listBlocks } from "@/api/blocks";
import { useEditorStore } from "@/stores/useEditorStore";
import type { Block } from "@/types/entities";

export interface PageBlockMap {
  /** `null` until the blocks are known (or without a page). */
  blocksById: Record<string, Block> | null;
  isLoading: boolean;
}

interface Loaded {
  pageId: string;
  blocksById: Record<string, Block>;
}

/**
 * The blocks of any page, for the `[[Page#` and `[[Page^` menus. The open page is read from the
 * editor store, which has edits that are not saved yet; any other page is read through the API.
 * Nothing is kept once the menu closes: what the menus show is derived, so a menu that opens
 * later asks again.
 */
export function usePageBlockMap(pageId: string | null): PageBlockMap {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!pageId) {
      setLoaded(null);
      return;
    }
    // Read the store at this moment instead of subscribing: every block has its own editor,
    // and none of them should re-render on each keystroke elsewhere.
    const editor = useEditorStore.getState();
    if (editor.loadedPageId === pageId) {
      setLoaded({ pageId, blocksById: editor.blocksById });
      return;
    }

    let isCurrent = true;
    listBlocks(pageId)
      .then((blocks) => {
        if (!isCurrent) return;
        setLoaded({ pageId, blocksById: Object.fromEntries(blocks.map((b) => [b.id, b])) });
      })
      .catch(() => {
        // A page whose blocks cannot be read simply has nothing to offer.
        if (isCurrent) setLoaded({ pageId, blocksById: {} });
      });
    return () => {
      isCurrent = false;
    };
  }, [pageId]);

  if (!pageId) return { blocksById: null, isLoading: false };
  if (loaded?.pageId !== pageId) return { blocksById: null, isLoading: true };
  return { blocksById: loaded.blocksById, isLoading: false };
}
