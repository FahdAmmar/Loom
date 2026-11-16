import { findBlockElement } from "@/features/editor/useActiveHeading";

export const FLASH_DURATION_MS = 1500;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Brings a block into view. Returns false when no block with that id is on the page. */
export function scrollToBlock(blockId: string): boolean {
  const element = findBlockElement(blockId);
  if (!element) return false;
  element.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block: "start",
  });
  return true;
}

/**
 * Marks a block for a moment so the eye finds it after a jump. Under reduced motion there is
 * no flash at all: the scroll alone shows where the link led. Returns a function that clears it.
 */
export function flashBlock(blockId: string): () => void {
  const element = findBlockElement(blockId);
  if (!element || prefersReducedMotion()) return () => {};
  element.setAttribute("data-flash", "");
  const timer = setTimeout(() => element.removeAttribute("data-flash"), FLASH_DURATION_MS);
  return () => {
    clearTimeout(timer);
    element.removeAttribute("data-flash");
  };
}
