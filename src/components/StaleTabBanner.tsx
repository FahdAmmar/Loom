import { useState, useSyncExternalStore } from "react";

import { tabSync } from "@/api/tabSync";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/useT";
import { useEditorStore } from "@/stores/useEditorStore";

/**
 * Shown when another tab has saved since this one loaded. This tab stops writing
 * (see `api/tabSync.ts`) so it cannot erase the other tab's work, and the person
 * decides: reload to see the latest data, or keep this tab's version. It never
 * reloads by itself — they may be in the middle of typing.
 */
export function StaleTabBanner() {
  const t = useT();
  const stale = useSyncExternalStore(tabSync.subscribe, tabSync.isStale);
  const [keeping, setKeeping] = useState(false);

  if (!stale) return null;

  function reload() {
    useEditorStore.getState().clear(); // hands over any edit that is still debounced
    location.reload();
  }

  async function keep() {
    setKeeping(true);
    try {
      await tabSync.keepThisTabsVersion();
    } finally {
      setKeeping(false);
    }
  }

  return (
    <div
      role="alert"
      className="border-border bg-accent text-accent-foreground flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2 text-sm print:hidden"
    >
      <p className="flex-[1_1_18rem]">
        {t("stale.message")} <span className="text-text-faint">{t("stale.notSaved")}</span>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" onClick={reload}>
          {t("stale.reload")}
        </Button>
        <Button size="sm" variant="outline" disabled={keeping} onClick={keep}>
          {t("stale.keep")}
        </Button>
      </div>
    </div>
  );
}
