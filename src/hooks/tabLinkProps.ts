import type { MouseEvent } from "react";

import { opensInNewTab } from "@/lib/tabs";
import { useTabsStore } from "@/stores/useTabsStore";

/**
 * Props for a link that opens a tab (in the background) on a middle click or a ⌘ / Ctrl click and
 * behaves as usual otherwise; `onPlainClick` runs only for an ordinary click. Not a hook, so lists
 * can call it per row. The middle button's press is cancelled too, or Windows starts autoscrolling.
 */
export function tabLinkProps(path: string, onPlainClick?: () => void) {
  /** True when the click asked for another tab and was taken. */
  function openInTab(event: MouseEvent): boolean {
    if (!opensInNewTab(event)) return false;
    event.preventDefault();
    useTabsStore.getState().openTab(path);
    return true;
  }

  return {
    onClick: (event: MouseEvent) => {
      if (!openInTab(event)) onPlainClick?.();
    },
    onAuxClick: (event: MouseEvent) => {
      openInTab(event);
    },
    onMouseDown: (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    },
  };
}
