import { useMemo } from "react";

import { OutlineList } from "@/features/editor/components/OutlineList";
import { useActiveHeading } from "@/features/editor/useActiveHeading";
import { useT } from "@/i18n/useT";
import { getOutline } from "@/lib/outline";
import { useEditorStore } from "@/stores/useEditorStore";

interface TocBlockViewProps {
  pageId: string;
}

export function TocBlockView({ pageId }: TocBlockViewProps) {
  const blocksById = useEditorStore((s) => s.blocksById);
  const collapsedToggleIds = useEditorStore((s) => s.collapsedToggleIds);
  const t = useT();

  const items = useMemo(
    () => getOutline(blocksById, pageId, collapsedToggleIds),
    [blocksById, pageId, collapsedToggleIds],
  );
  const activeId = useActiveHeading(items.map((item) => item.blockId));

  return (
    <nav
      aria-label={t("toc.title")}
      className="border-border bg-card/40 w-full rounded-lg border pt-2 print:border-0"
    >
      <p className="text-muted-foreground px-4 pb-1 text-sm font-medium">{t("toc.title")}</p>
      {items.length > 0 ? (
        <OutlineList items={items} activeId={activeId} />
      ) : (
        <p className="text-text-faint px-4 pb-3 text-sm">{t("toc.empty")}</p>
      )}
    </nav>
  );
}
