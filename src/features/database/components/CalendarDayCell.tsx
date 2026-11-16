import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { KeyboardEvent } from "react";

import { CalendarChip } from "@/features/database/components/CalendarChip";
import {
  calendarDayId,
  isFocusKey,
  splitDayPages,
  type CalendarDay,
  type FocusKey,
} from "@/features/database/calendarUtils";
import { useT } from "@/i18n/useT";
import { formatDateKey } from "@/lib/calendar";
import { cn } from "@/lib/utils";
import type { Page } from "@/types/entities";

interface CalendarDayCellProps {
  day: CalendarDay;
  locale: string;
  isToday: boolean;
  /** The day Tab lands on: one day of the grid at a time (roving tab index). */
  isActive: boolean;
  /** A page is being added (to any day): the "add a page" buttons wait until it is done. */
  isAdding: boolean;
  isSaving: (pageId: string) => boolean;
  onFocusDay: (dateKey: string) => void;
  onNavigate: (dateKey: string, key: FocusKey) => void;
  onAddPage: (dateKey: string) => void;
  onShowAll: (dateKey: string) => void;
  onChangeDate: (page: Page) => void;
  onClearDate: (page: Page) => void;
}

/**
 * One day of the grid: its number, the pages dated on it (three at most, the rest behind "+N more")
 * and a way to add a page on it. The cell itself takes focus and the arrow keys; its controls are
 * reached with Tab once it has focus. It is also the target a chip is dropped on.
 */
export function CalendarDayCell({
  day,
  locale,
  isToday,
  isActive,
  isAdding,
  isSaving,
  onFocusDay,
  onNavigate,
  onAddPage,
  onShowAll,
  onChangeDate,
  onClearDate,
}: CalendarDayCellProps) {
  const t = useT();
  const { setNodeRef, isOver } = useDroppable({ id: calendarDayId(day.dateKey) });
  const { shown, hiddenCount } = splitDayPages(day.pages);
  const isEmpty = day.pages.length === 0;
  const fullDate = formatDateKey(day.dateKey, locale);
  const tabIndex = isActive ? 0 : -1;

  const label = isEmpty
    ? fullDate
    : t(day.pages.length === 1 ? "calendarView.dayOne" : "calendarView.dayMany", {
        date: fullDate,
        count: day.pages.length,
      });

  function handleKeyDown(event: KeyboardEvent<HTMLTableCellElement>) {
    // Keys pressed inside a control belong to that control.
    if (event.target !== event.currentTarget) return;
    if (event.altKey || event.ctrlKey || event.metaKey || !isFocusKey(event.key)) return;
    event.preventDefault();
    onNavigate(day.dateKey, event.key);
  }

  return (
    <td
      ref={setNodeRef}
      data-date-key={day.dateKey}
      tabIndex={tabIndex}
      aria-label={label}
      aria-current={isToday ? "date" : undefined}
      onFocus={() => onFocusDay(day.dateKey)}
      onKeyDown={handleKeyDown}
      className={cn(
        "group/day border-border relative h-28 border p-0 align-top outline-none",
        "focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-inset",
        isOver && "bg-accent ring-ring ring-2 ring-inset",
      )}
    >
      <div className="flex h-full min-h-28 flex-col gap-1 p-1">
        <button
          type="button"
          disabled={isAdding}
          tabIndex={tabIndex}
          aria-label={t("calendarView.addToDay", { date: fullDate })}
          onClick={() => onAddPage(day.dateKey)}
          className={cn(
            "focus-visible:ring-ring flex items-center justify-center rounded outline-none focus-visible:ring-2 disabled:opacity-50",
            // An empty day is one big target; a day with pages keeps the small button in its corner.
            isEmpty
              ? "text-text-faint hover:bg-accent/60 absolute inset-0 opacity-0 hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
              : "text-text-faint hover:text-foreground absolute end-1 top-1 z-10 size-5 opacity-0 group-focus-within/day:opacity-100 group-hover/day:opacity-100 pointer-coarse:opacity-100",
          )}
        >
          <Plus className="size-4" />
        </button>
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none relative flex size-6 items-center justify-center self-start rounded-full text-xs",
            isToday ? "border-brand-gold border font-semibold" : "text-muted-foreground",
          )}
        >
          {day.day}
        </span>
        {shown.length > 0 && (
          <ul className="relative flex min-w-0 flex-col gap-0.5">
            {shown.map((page) => (
              <CalendarChip
                key={page.id}
                page={page}
                tabbable={isActive}
                isSaving={isSaving(page.id)}
                onChangeDate={onChangeDate}
                onClearDate={onClearDate}
              />
            ))}
          </ul>
        )}
        {hiddenCount > 0 && (
          <button
            type="button"
            tabIndex={tabIndex}
            aria-label={t("calendarView.moreLabel", {
              more: t("calendarView.more", { count: hiddenCount }),
              date: fullDate,
            })}
            onClick={() => onShowAll(day.dateKey)}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring relative self-start rounded px-1 text-xs outline-none hover:underline focus-visible:ring-2"
          >
            {t("calendarView.more", { count: hiddenCount })}
          </button>
        )}
      </div>
    </td>
  );
}
