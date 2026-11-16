import { useEffect } from "react";

import { APP_NAME, formatDocumentTitle } from "@/lib/documentTitle";

/**
 * Names the browser tab after the screen that is showing (WCAG 2.4.2). Pass `null` while the
 * name is not known yet; the base title stays. Leaving the screen restores the base title, so a
 * screen that sets none never shows the previous screen's name.
 */
export function useDocumentTitle(screenTitle: string | null): void {
  useEffect(() => {
    document.title = formatDocumentTitle(screenTitle);
    return () => {
      document.title = APP_NAME;
    };
  }, [screenTitle]);
}
