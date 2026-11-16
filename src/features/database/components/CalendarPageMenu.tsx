import { CalendarClock, CalendarX2, MoreHorizontal } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import type { Page } from "@/types/entities";

export const CALENDAR_ICON_BUTTON_CLASS =
  "text-text-faint hover:text-foreground focus-visible:ring-ring flex size-5 shrink-0 items-center justify-center rounded outline-none focus-visible:ring-2 disabled:opacity-50";

interface CalendarPageMenuProps {
  page: Page;
  disabled?: boolean;
  /** -1 keeps the button out of the tab order, for a day that is not the grid's tab stop. */
  tabIndex?: number;
  className?: string;
  onChangeDate: () => void;
  /** Left out for a page with no date: it has none to clear, so the item is not offered. */
  onClearDate?: () => void;
}

/** The way to change a page's date without dragging it: "Change date…" and "Clear date". */
export function CalendarPageMenu({
  page,
  disabled,
  tabIndex,
  className,
  onChangeDate,
  onClearDate,
}: CalendarPageMenuProps) {
  const t = useT();
  const title = page.title || t("common.untitled");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          tabIndex={tabIndex}
          aria-label={t("calendarView.pageMenu", { title })}
          className={cn(CALENDAR_ICON_BUTTON_CLASS, className)}
        >
          <MoreHorizontal className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onChangeDate}>
          <CalendarClock className="size-3.5" aria-hidden="true" />
          {t("calendarView.changeDate")}
        </DropdownMenuItem>
        {onClearDate && (
          <DropdownMenuItem onSelect={onClearDate}>
            <CalendarX2 className="size-3.5" aria-hidden="true" />
            {t("calendarView.clearDate")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
