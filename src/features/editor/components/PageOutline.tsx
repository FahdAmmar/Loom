import { ChevronDown, ListTree } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { OutlineList } from "@/features/editor/components/OutlineList";
import { useActiveHeading } from "@/features/editor/useActiveHeading";
import { useT } from "@/i18n/useT";
import { getOutline } from "@/lib/outline";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/useEditorStore";

const MIN_HEADINGS = 2;

export function PageOutline({ pageId }: { pageId: string }) {
  const blocksById = useEditorStore((s) => s.blocksById);
  const collapsedToggleIds = useEditorStore((s) => s.collapsedToggleIds);
  const [isOpen, setOpen] = useState(true);
  const listId = useId();
  const t = useT();

  const items = useMemo(
    () => getOutline(blocksById, pageId, collapsedToggleIds),
    [blocksById, pageId, collapsedToggleIds],
  );
  const activeId = useActiveHeading(items.map((item) => item.blockId));

  if (items.length < MIN_HEADINGS) return null;

  return (
    <nav
      aria-label={t("outline.title")}
      className="border-border bg-card/40 mb-6 rounded-lg border print:hidden"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setOpen((open) => !open)}
        className="text-muted-foreground hover:text-foreground flex min-h-10 w-full items-center gap-2 px-3 text-sm font-medium"
      >
        <ListTree className="size-4 shrink-0" />
        <span className="flex-1 text-start">{t("outline.title")}</span>
        <ChevronDown
          className={cn("size-4 shrink-0 transition-transform", isOpen && "rotate-180")}
        />
      </button>

      {isOpen && <OutlineList id={listId} items={items} activeId={activeId} />}
    </nav>
  );
}
