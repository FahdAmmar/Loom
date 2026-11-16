import { useEffect, useMemo, useRef } from "react";

import { blocksInReadingOrder, findMatches } from "@/lib/findInPage";
import { useEditorStore } from "@/stores/useEditorStore";
import { activeMatch, useFindStore } from "@/stores/useFindStore";

/** Where the page scrolls to for the active match, or null when it is not on screen at all. */
function activeMatchElement(): Element | null {
  const state = useFindStore.getState();
  const match = activeMatch(state);
  if (!match) return null;
  // The highlighted text itself when there is one; otherwise the block (it may be off screen).
  return (
    document.querySelector(".find-match-active") ??
    document.querySelector(`[data-block-id="${match.blockId.replace(/["\\]/g, "\\$&")}"]`)
  );
}

function scrollToActiveMatch() {
  const element = activeMatchElement();
  if (!element) return;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  element.scrollIntoView?.({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
}

/**
 * Connects the find store to the page that is on screen: tells it which page that is, keeps the
 * list of matches in step with the blocks (searching the block model, so it does not matter
 * which editors are mounted) and scrolls to the active match when asked.
 */
export function useFindInPage(pageId: string) {
  const blocksById = useEditorStore((s) => s.blocksById);
  const loadedPageId = useEditorStore((s) => s.loadedPageId);
  const isOpen = useFindStore((s) => s.isOpen);
  const query = useFindStore((s) => s.query);
  const options = useFindStore((s) => s.options);
  const scrollTick = useFindStore((s) => s.scrollTick);

  useEffect(() => {
    useFindStore.getState().attachPage(pageId);
    return () => useFindStore.getState().detachPage();
  }, [pageId]);

  const isSearching = isOpen && query !== "" && loadedPageId === pageId;
  const matches = useMemo(
    () =>
      isSearching ? findMatches(blocksInReadingOrder(blocksById, pageId), query, options) : [],
    [isSearching, blocksById, pageId, query, options],
  );

  // A new query or option starts again at the first match and scrolls to it; an edit to the page
  // only refreshes the list, so typing in a block never makes the page jump to a match.
  const previousInputs = useRef({ isSearching, query, options });
  useEffect(() => {
    const before = previousInputs.current;
    const inputsChanged =
      before.isSearching !== isSearching ||
      before.query !== query ||
      before.options !== options;
    previousInputs.current = { isSearching, query, options };

    const find = useFindStore.getState();
    find.setMatches(matches, inputsChanged ? 0 : undefined);
    if (inputsChanged && matches.length > 0) find.requestScroll();
  }, [matches, isSearching, query, options]);

  const handledScrollTick = useRef(scrollTick);
  useEffect(() => {
    if (scrollTick === handledScrollTick.current) return;
    handledScrollTick.current = scrollTick;
    scrollToActiveMatch();
  }, [scrollTick]);
}
