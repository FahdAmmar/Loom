import { useDroppable } from "@dnd-kit/core";
import { useId } from "react";

import { CalendarChip } from "@/features/database/components/CalendarChip";
import { NO_DATE_DROP_ID } from "@/features/database/calendarUtils";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import type { Page } from "@/types/entities";

interface NoDateTrayProps {
  pages: Page[];
  isSaving: (pageId: string) => boolean;
  onChangeDate: (page: Page) => void;
}

/** The pages with no date. Dropping a chip here takes its date away; dragging one out gives it one. */
export function NoDateTray({ pages, isSaving, onChangeDate }: NoDateTrayProps) {
  const t = useT();
  const headingId = useId();
  const { setNodeRef, isOver } = useDroppable({ id: NO_DATE_DROP_ID });

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn(
        "border-border mt-3 rounded-md border border-dashed p-2",
        isOver && "bg-accent ring-ring ring-2 ring-inset",
      )}
    >
      <h3 id={headingId} className="text-muted-foreground mb-1.5 text-xs font-medium">
        {t("calendarView.noDate")}{" "}
        <span className="text-text-faint font-normal">{pages.length}</span>
      </h3>
      {pages.length === 0 ? (
        <p className="text-text-faint text-xs">{t("calendarView.noDateEmpty")}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {pages.map((page) => (
            <CalendarChip
              key={page.id}
              page={page}
              tabbable
              isSaving={isSaving(page.id)}
              onChangeDate={onChangeDate}
              className="w-56 max-w-full"
            />
          ))}
        </ul>
      )}
    </section>
  );
}
