import { ChevronLeft, ChevronRight } from "lucide-react";

import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";

interface CalendarMonthNavProps {
  /** The month shown, already written in the user's language ("October 2026"). */
  title: string;
  onPrevious: () => void;
  onNext: () => void;
  /** "sm" fits the sidebar calendar; "md" a calendar that has the room. */
  size?: "sm" | "md";
  className?: string;
}

const BUTTON_CLASS =
  "text-muted-foreground hover:bg-accent focus-visible:ring-ring flex items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none";

/** The "previous month  ·  title  ·  next month" row above a month grid. */
export function CalendarMonthNav({
  title,
  onPrevious,
  onNext,
  size = "sm",
  className,
}: CalendarMonthNavProps) {
  const t = useT();
  const buttonSize = size === "sm" ? "size-6" : "size-8";
  const iconSize = size === "sm" ? "size-3.5" : "size-4";

  return (
    <div className={cn("flex items-center justify-between", className)}>
      <button
        type="button"
        onClick={onPrevious}
        aria-label={t("calendar.previous")}
        className={cn(BUTTON_CLASS, buttonSize)}
      >
        <ChevronLeft className={cn(iconSize, "rtl:-scale-x-100")} />
      </button>
      <span
        className={cn("text-foreground font-medium", size === "sm" ? "text-xs" : "text-sm")}
        aria-live="polite"
      >
        {title}
      </span>
      <button
        type="button"
        onClick={onNext}
        aria-label={t("calendar.next")}
        className={cn(BUTTON_CLASS, buttonSize)}
      >
        <ChevronRight className={cn(iconSize, "rtl:-scale-x-100")} />
      </button>
    </div>
  );
}
