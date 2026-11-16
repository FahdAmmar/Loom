import type { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

import { todayDateKey } from "@/api/dailyNotes";
import { TaskMetaControls } from "@/components/TaskMetaControls";
import { LazyBlockText } from "@/features/editor/components/LazyBlockText";
import type { BlockEditingHandlers } from "@/features/editor/types";
import { SELECTED_BLOCK_CLASS, useBlockSelectable } from "@/features/editor/useBlockSelectable";
import { useT } from "@/i18n/useT";
import { extractPlainText } from "@/lib/blocks";
import { isValidDateKey } from "@/lib/dateKey";
import { isTaskPriority, type TaskMetaPatch } from "@/lib/tasks";
import { detectTextDirection } from "@/lib/textDirection";
import { cn } from "@/lib/utils";
import type { Block } from "@/types/entities";

interface ListItemViewProps extends BlockEditingHandlers {
  block: Block & {
    content: { html?: string; checked?: boolean; due?: unknown; priority?: unknown };
  };
  numberInList?: number;
  onToggleChecked?: () => void;
  /** Only checklist items get a due date and priority. */
  onChangeTaskMeta?: (patch: TaskMetaPatch) => void;
  sortable: ReturnType<typeof useSortable>;
}

export function ListItemView({
  block,
  numberInList,
  onToggleChecked,
  onChangeTaskMeta,
  sortable,
  ...handlers
}: ListItemViewProps) {
  const html = typeof block.content.html === "string" ? block.content.html : "";
  const t = useT();
  const { isSelected, captureProps } = useBlockSelectable(block.id);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = sortable;
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <li
      ref={setNodeRef}
      data-block-id={block.id}
      dir={detectTextDirection(extractPlainText(block))}
      style={style}
      {...captureProps}
      className={cn(
        "group/item marker:text-text-faint -ms-6 flex flex-wrap items-start gap-1 py-0.5 ps-6",
        isDragging && "opacity-40",
        isSelected && SELECTED_BLOCK_CLASS,
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t("block.dragHandle")}
        className="text-text-faint hover:text-foreground mt-1 flex size-4 shrink-0 cursor-grab touch-none items-center justify-center opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="size-3.5" />
      </button>
      <span className="flex items-start gap-2">
        {block.type === "checklist" ? (
          <input
            type="checkbox"
            checked={Boolean(block.content.checked)}
            onChange={onToggleChecked}
            aria-label={t(block.content.checked ? "list.markNotDone" : "list.markDone")}
            className="mt-1.5 size-3.5 shrink-0 cursor-pointer accent-[var(--brand-mint)]"
          />
        ) : block.type === "numberedList" ? (
          <span className="text-text-faint mt-0.5 min-w-4 shrink-0 text-sm tabular-nums">
            {numberInList}.
          </span>
        ) : (
          <span className="bg-text-faint mt-2.5 size-1.5 shrink-0 rounded-full" />
        )}
      </span>
      <LazyBlockText
        blockId={block.id}
        html={html}
        placeholder={t(
          block.type === "checklist" ? "list.todoPlaceholder" : "list.itemPlaceholder",
        )}
        className={cn(block.content.checked && "text-muted-foreground line-through")}
        {...handlers}
      />
      {block.type === "checklist" && onChangeTaskMeta && (
        <TaskMetaControls
          quiet
          due={isValidDateKey(block.content.due) ? block.content.due : null}
          priority={isTaskPriority(block.content.priority) ? block.content.priority : null}
          checked={Boolean(block.content.checked)}
          todayKey={todayDateKey()}
          onChange={onChangeTaskMeta}
          className="w-full ps-9 sm:w-auto sm:ps-0"
        />
      )}
    </li>
  );
}
