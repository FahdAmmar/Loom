import { useEffect } from "react";
import { useNavigate } from "react-router";

import { tabIndexForDigit } from "@/lib/tabs";
import { useTabsStore } from "@/stores/useTabsStore";

/**
 * Alt+1 … Alt+9 jump to a tab. ⌘/Ctrl+Tab and ⌘/Ctrl+W belong to the browser, so they are not
 * used. Nothing happens, and the key keeps its normal meaning, while fewer than two tabs are open.
 */
export function useTabShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const { tabs } = useTabsStore.getState();
      if (tabs.length < 2) return;
      // `code`, not `key`: with Option held a Mac types a symbol instead of the digit.
      const index = tabIndexForDigit(event.code, tabs.length);
      const target = index === null ? undefined : tabs[index];
      if (!target) return;
      event.preventDefault();
      navigate(target.path, { viewTransition: true });
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);
}
