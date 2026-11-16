import type { Page } from "@/types/entities";

/** Below this width two columns would leave each one too narrow to read, so the split is off. */
export const SPLIT_MIN_WIDTH_PX = 1024;

export const SPLIT_MEDIA_QUERY = `(min-width: ${SPLIT_MIN_WIDTH_PX}px)`;

export interface SplitPageOptions {
  mainPageId: string;
  splitPageId: string | null;
  pagesById: Record<string, Page>;
}

/**
 * The page the second pane should show, or `null` when there is nothing to show: no second page
 * chosen, or it is the page already on screen (a second copy would only repeat it), or it no
 * longer exists.
 */
export function resolveSplitPage({
  mainPageId,
  splitPageId,
  pagesById,
}: SplitPageOptions): Page | null {
  if (splitPageId === null || splitPageId === mainPageId) return null;
  return pagesById[splitPageId] ?? null;
}

/** True once the page list is known and the chosen second page is not in it any more. */
export function isSplitPageGone(
  splitPageId: string | null,
  pagesById: Record<string, Page>,
  hasLoaded: boolean,
): boolean {
  return hasLoaded && splitPageId !== null && !(splitPageId in pagesById);
}
