import { useDraggable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { Link } from "react-router";

import {
  CALENDAR_ICON_BUTTON_CLASS,
  CalendarPageMenu,
} from "@/features/database/components/CalendarPageMenu";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import type { Page } from "@/types/entities";

const CHIP_CLASS =
  "border-border bg-card text-card-foreground flex min-w-0 items-center gap-0.5 rounded border px-0.5 py-px text-xs shadow-xs";

// A day is narrow, so the drag handle and the menu button lie over the ends of the chip, where the
// title would be cut anyway, and show on hover and focus (always on touch screens, which cannot hover).
const OVERLAY_CONTROL_CLASS =
  "bg-card absolute top-1/2 -translate-y-1/2 opacity-0 shadow-xs group-focus-within/chip:opacity-100 group-hover/chip:opacity-100 pointer-coarse:opacity-100";

/** Icon and title of a page; also what a chip shows under the pointer while it is dragged. */
function ChipTitle({ page }: { page: Page }) {
  const t = useT();
  return (
    <>
      {page.icon && <span aria-hidden="true">{page.icon}</span>}
      <span className="min-w-0 truncate" dir="auto">
        {page.title || t("common.untitled")}
      </span>
    </>
  );
}

/** A page's link: icon and title, truncated to the room of its day. */
export function ChipLink({
  page,
  tabIndex,
  className,
}: {
  page: Page;
  tabIndex?: number;
  className?: string;
}) {
  return (
    <Link
      viewTransition
      to={`/w/${page.workspaceId}/p/${page.id}`}
      tabIndex={tabIndex}
      className={cn(
        "focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-1 rounded py-0.5 outline-none hover:underline focus-visible:ring-2",
        className,
      )}
    >
      <ChipTitle page={page} />
    </Link>
  );
}

/** The chip being carried: the same face, lifted. */
export function CalendarChipPreview({ page }: { page: Page }) {
  return (
    <div className={cn(CHIP_CLASS, "w-48 gap-1 px-1.5 py-1 shadow-md")}>
      <GripVertical className="text-text-faint size-3.5 shrink-0" aria-hidden="true" />
      <ChipTitle page={page} />
    </div>
  );
}

interface CalendarChipProps {
  page: Page;
  /** Whether Tab reaches the chip's controls: only the focused day's do, so the grid is one tab stop. */
  tabbable: boolean;
  /** Its date is being saved; it is already drawn in its new place and cannot be moved again yet. */
  isSaving: boolean;
  onChangeDate: (page: Page) => void;
  /** Left out in the "No date" tray, where there is no date to clear. */
  onClearDate?: (page: Page) => void;
  className?: string;
}

/** A page on its day (or in the tray): drag it by the handle, open it by the title, or use its menu. */
export function CalendarChip({
  page,
  tabbable,
  isSaving,
  onChangeDate,
  onClearDate,
  className,
}: CalendarChipProps) {
  const t = useT();
  const title = page.title || t("common.untitled");
  const tabIndex = tabbable ? 0 : -1;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: page.id,
    disabled: isSaving,
  });

  return (
    <li
      ref={setNodeRef}
      aria-busy={isSaving || undefined}
      className={cn(
        CHIP_CLASS,
        "group/chip relative",
        isDragging && "opacity-40",
        isSaving && "opacity-70",
        className,
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        tabIndex={tabIndex}
        aria-label={t("calendarView.dragPage", { title })}
        className={cn(
          CALENDAR_ICON_BUTTON_CLASS,
          OVERLAY_CONTROL_CLASS,
          "start-0.5 cursor-grab touch-none active:cursor-grabbing",
        )}
      >
        <GripVertical className="size-3.5" />
      </button>
      <ChipLink page={page} tabIndex={tabIndex} className="px-1.5" />
      <CalendarPageMenu
        page={page}
        disabled={isSaving}
        tabIndex={tabIndex}
        className={cn(OVERLAY_CONTROL_CLASS, "end-0.5")}
        onChangeDate={() => onChangeDate(page)}
        onClearDate={onClearDate && (() => onClearDate(page))}
      />
    </li>
  );
}
