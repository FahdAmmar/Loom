import { Flag, X } from "lucide-react";
import { useEffect, useRef } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import { isValidDateKey } from "@/lib/dateKey";
import {
  bucketTask,
  isTaskPriority,
  TASK_PRIORITIES,
  type TaskMetaPatch,
  type TaskPriority,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

const PRIORITY_LABEL_KEYS: Record<TaskPriority, MessageKey> = {
  1: "task.priorityHigh",
  2: "task.priorityMedium",
  3: "task.priorityLow",
};

const PRIORITY_TEXT_CLASS: Record<TaskPriority, string> = {
  1: "text-destructive",
  2: "text-brand-gold",
  3: "text-muted-foreground",
};

const NO_PRIORITY = "none";

function parsePriority(value: string): TaskPriority | null {
  const priority = Number(value);
  return isTaskPriority(priority) ? priority : null;
}

interface TaskMetaControlsProps {
  due: string | null;
  priority: TaskPriority | null;
  checked: boolean;
  /** "YYYY-MM-DD" in local time, passed in so the component stays deterministic. */
  todayKey: string;
  onChange: (patch: TaskMetaPatch) => void;
  /** Hide the controls until hover or focus while nothing is set, so an empty checklist stays calm. */
  quiet?: boolean;
  className?: string;
}

/** Due date and priority for one task, used in the editor and on the Tasks page. */
export function TaskMetaControls({
  due,
  priority,
  checked,
  todayKey,
  onChange,
  quiet = false,
  className,
}: TaskMetaControlsProps) {
  const t = useT();
  const dateInputRef = useRef<HTMLInputElement>(null);
  const bucket = checked ? "none" : bucketTask({ due }, todayKey);
  const isEmpty = due === null && priority === null;

  // The date field is uncontrolled so typing a date segment by segment is never
  // overwritten; this keeps it in step with changes made elsewhere (clear, undo, another tab).
  useEffect(() => {
    const input = dateInputRef.current;
    if (input && input.value !== (due ?? "")) input.value = due ?? "";
  }, [due]);

  // Committing on blur (not on every keystroke) matters on the Tasks page, where a new
  // date moves the row to another group and would steal focus mid-typing.
  function commitDate(value: string) {
    if (value === (due ?? "")) return;
    if (value === "") onChange({ due: null });
    else if (isValidDateKey(value)) onChange({ due: value });
  }

  const priorityLabel = t(priority ? PRIORITY_LABEL_KEYS[priority] : "task.priorityNone");

  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-1.5",
        quiet &&
          isEmpty &&
          "opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100",
        className,
      )}
    >
      {bucket === "overdue" && (
        <span className="bg-destructive/10 text-destructive rounded px-1.5 py-0.5 text-[11px] font-medium">
          {t("tasks.overdue")}
        </span>
      )}
      {bucket === "today" && (
        <span className="bg-brand-gold/10 text-brand-gold rounded px-1.5 py-0.5 text-[11px] font-medium">
          {t("tasks.today")}
        </span>
      )}

      <span className="flex items-center">
        <input
          ref={dateInputRef}
          type="date"
          defaultValue={due ?? ""}
          aria-label={t("task.dueDate")}
          onBlur={(event) => commitDate(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitDate(event.currentTarget.value);
          }}
          className="border-border text-foreground focus-visible:ring-ring h-6 rounded-md border bg-transparent px-1.5 text-xs focus-visible:ring-2 focus-visible:outline-none"
        />
        {due !== null && (
          <button
            type="button"
            aria-label={t("task.dueClear")}
            onClick={() => onChange({ due: null })}
            className="text-text-faint hover:text-foreground focus-visible:ring-ring flex size-6 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:outline-none"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </span>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t("task.priorityValue", { priority: priorityLabel })}
            className={cn(
              "hover:bg-accent focus-visible:ring-ring flex h-6 items-center gap-1 rounded-md px-1.5 text-xs focus-visible:ring-2 focus-visible:outline-none",
              priority ? PRIORITY_TEXT_CLASS[priority] : "text-text-faint",
            )}
          >
            <Flag className={cn("size-3.5", priority && "fill-current")} aria-hidden="true" />
            {priority && <span>{priorityLabel}</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            value={priority === null ? NO_PRIORITY : String(priority)}
            onValueChange={(value) => onChange({ priority: parsePriority(value) })}
          >
            {TASK_PRIORITIES.map((level) => (
              <DropdownMenuRadioItem key={level} value={String(level)}>
                {t(PRIORITY_LABEL_KEYS[level])}
              </DropdownMenuRadioItem>
            ))}
            <DropdownMenuRadioItem value={NO_PRIORITY}>
              {t("task.priorityNone")}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
