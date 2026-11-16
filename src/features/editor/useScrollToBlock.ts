import { useEffect, useRef } from "react";
import { useLocation, useSearchParams } from "react-router";

import { BLOCK_QUERY_PARAM } from "@/features/editor/nodes/pageLinkNode";
import { flashBlock, scrollToBlock } from "@/features/editor/scrollToBlock";
import { useEditorStore } from "@/stores/useEditorStore";

interface UseScrollToBlockOptions {
  /** Called once when `?block=` names a block that is not on the page. */
  onMissing: () => void;
}

/**
 * Follows a link to a block: once this page's blocks are loaded, scrolls to the block named by
 * `?block=` and flashes it. Opening the same link again scrolls again (every navigation has its
 * own `location.key`); a block that no longer exists leaves the page where it is.
 */
export function useScrollToBlock(pageId: string, { onMissing }: UseScrollToBlockOptions) {
  const [searchParams] = useSearchParams();
  const { key: locationKey } = useLocation();
  const blockId = searchParams.get(BLOCK_QUERY_PARAM);
  const isLoaded = useEditorStore((s) => s.loadedPageId === pageId && !s.isLoading);
  const handledKeyRef = useRef<string | null>(null);
  const onMissingRef = useRef(onMissing);
  useEffect(() => {
    onMissingRef.current = onMissing;
  });

  useEffect(() => {
    if (!blockId || !isLoaded || handledKeyRef.current === locationKey) return;

    // Wait one frame: the rows of a freshly loaded page are drawn after the store changes. The
    // navigation counts as handled only once it ran, so a cancelled frame is tried again.
    let stopFlash = () => {};
    const frame = requestAnimationFrame(() => {
      handledKeyRef.current = locationKey;
      if (scrollToBlock(blockId)) stopFlash = flashBlock(blockId);
      else onMissingRef.current();
    });
    return () => {
      cancelAnimationFrame(frame);
      stopFlash();
    };
  }, [blockId, isLoaded, locationKey]);
}
