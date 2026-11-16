import { useDeferredValue, useMemo } from "react";

import { localeFromDirection } from "@/i18n";
import { useT } from "@/i18n/useT";
import { countPageWords, readingMinutes } from "@/lib/stats";
import { useEditorStore } from "@/stores/useEditorStore";
import { useSettingsStore } from "@/stores/useSettingsStore";

interface PageStatsProps {
  pageId: string;
}

/** Word count and reading time of the open page, derived from its blocks and never stored. */
export function PageStats({ pageId }: PageStatsProps) {
  const t = useT();
  const locale = useSettingsStore((s) => localeFromDirection(s.direction));
  const blocksById = useEditorStore((s) => s.blocksById);
  const isLoading = useEditorStore((s) => s.isLoading);
  const loadedPageId = useEditorStore((s) => s.loadedPageId);

  // Counting runs at a lower priority than typing, so a long page never delays a keystroke.
  const deferredBlocks = useDeferredValue(blocksById);
  const words = useMemo(
    () => countPageWords(deferredBlocks, pageId, locale),
    [deferredBlocks, pageId, locale],
  );

  // While another page's blocks are still loaded the count would belong to the wrong page.
  if (isLoading || loadedPageId !== pageId || words === 0) return null;

  return (
    <p className="text-text-faint mt-1 text-xs print:hidden">
      {t("stats.summary", { words, minutes: readingMinutes(words) })}
    </p>
  );
}
