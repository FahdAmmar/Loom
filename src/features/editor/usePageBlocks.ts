import { useMemo } from "react";

import { usePageBlockMap } from "@/features/editor/usePageBlockMap";
import { getReadingOrderBlocks } from "@/lib/blocks";
import type { Block } from "@/types/entities";

export interface PageBlocks {
  /** Every block of the page, in reading order. */
  blocks: Block[];
  isLoading: boolean;
}

/** The blocks of any page, for the `[[Page^` menu. */
export function usePageBlocks(pageId: string | null): PageBlocks {
  const { blocksById, isLoading } = usePageBlockMap(pageId);
  const blocks = useMemo(
    () => (pageId && blocksById ? getReadingOrderBlocks(blocksById, pageId) : []),
    [pageId, blocksById],
  );
  return { blocks, isLoading };
}
