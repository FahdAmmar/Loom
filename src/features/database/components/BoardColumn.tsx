import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { useId, type ReactNode } from "react";

import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";

interface BoardColumnProps {
  id: string;
  label: string;
  count: number;
  /** A dragged card is over this column and would move to it. */
  isDropTarget: boolean;
  isAdding: boolean;
  onAddPage: () => void;
  children: ReactNode;
}

/** One column of the board: a place cards can be dropped on, with an "add a page" button below. */
export function BoardColumn({
  id,
  label,
  count,
  isDropTarget,
  isAdding,
  onAddPage,
  children,
}: BoardColumnProps) {
  const t = useT();
  const labelId = useId();
  const { setNodeRef } = useDroppable({ id });

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={labelId}
      className={cn(
        "bg-muted/40 flex w-64 shrink-0 flex-col gap-2 rounded-lg border border-transparent p-2",
        // A border as well as a colour, so the target is not shown by colour alone.
        isDropTarget && "border-ring bg-accent/60 border-dashed",
      )}
    >
      <div className="flex items-baseline gap-2 px-1">
        <span id={labelId} className="text-foreground min-w-0 truncate text-sm font-semibold">
          {label}
        </span>
        <span className="text-text-faint text-xs">
          {t(count === 1 ? "boardView.countOne" : "boardView.count", { count })}
        </span>
      </div>
      <ul className="flex min-h-12 flex-1 flex-col gap-2">{children}</ul>
      <button
        type="button"
        disabled={isAdding}
        onClick={onAddPage}
        aria-label={t("boardView.addCardTo", { column: label })}
        className="text-text-faint hover:text-foreground hover:bg-accent focus-visible:ring-ring flex items-center gap-1.5 rounded px-2 py-1.5 text-xs outline-none focus-visible:ring-2 disabled:opacity-50"
      >
        <Plus className="size-3.5" />
        {t("page.new")}
      </button>
    </section>
  );
}
