import { useEffect } from "react";
import { useNavigate } from "react-router";

import { useFindStore } from "@/stores/useFindStore";
import { useFocusModeStore } from "@/stores/useFocusModeStore";
import { usePageStore } from "@/stores/usePageStore";
import { useSearchStore } from "@/stores/useSearchStore";
import { WORKSPACE_ID } from "@/lib/workspace";

/** Text selected on the page, offered as the first thing to find (like the browser's own find). */
function selectedSingleLine(): string {
  const text = window.getSelection()?.toString() ?? "";
  return text.length > 0 && text.length <= 100 && !/[\r\n]/.test(text) ? text : "";
}

export function useGlobalShortcuts() {
  const toggleCommandPalette = useSearchStore((s) => s.toggleCommandPalette);
  const closeCommandPalette = useSearchStore((s) => s.closeCommandPalette);
  const createPage = usePageStore((s) => s.createPage);
  const navigate = useNavigate();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isMod = event.metaKey || event.ctrlKey;
      if (!isMod) return;
      const key = event.key.toLowerCase();

      if (key === "f" && event.shiftKey) {
        event.preventDefault();
        useFocusModeStore.getState().toggle();
      } else if (key === "f") {
        // Only where a page is on screen; elsewhere the browser's own find is left alone.
        const find = useFindStore.getState();
        if (find.pageId === null) return;
        event.preventDefault();
        const selected = selectedSingleLine();
        if (selected) find.setQuery(selected);
        find.open();
      } else if (key === "g") {
        const find = useFindStore.getState();
        if (!find.isOpen) return;
        event.preventDefault();
        if (event.shiftKey) find.previous();
        else find.next();
      } else if (key === "k") {
        event.preventDefault();
        toggleCommandPalette();
      } else if (key === "n") {
        event.preventDefault();
        closeCommandPalette();
        createPage(WORKSPACE_ID, null).then((page) => {
          navigate(`/w/${WORKSPACE_ID}/p/${page.id}`, { viewTransition: true });
        });
      } else if (key === "s") {
        // Autosave already persists every change — just stop the browser's
        // native "Save Page As" dialog from popping up unexpectedly.
        event.preventDefault();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
