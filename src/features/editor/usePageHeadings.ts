import { useMemo } from "react";

import { usePageBlockMap } from "@/features/editor/usePageBlockMap";
import { getOutline, type OutlineItem } from "@/lib/outline";

export interface PageHeadings {
  items: OutlineItem[];
  isLoading: boolean;
}

/** The headings of any page, for the `[[Page#` menu. */
export function usePageHeadings(pageId: string | null): PageHeadings {
  const { blocksById, isLoading } = usePageBlockMap(pageId);
  const items = useMemo(
    () => (pageId && blocksById ? getOutline(blocksById, pageId) : []),
    [pageId, blocksById],
  );
  return { items, isLoading };
}
