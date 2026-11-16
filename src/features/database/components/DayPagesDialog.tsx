import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ChipLink } from "@/features/database/components/CalendarChip";
import { CalendarPageMenu } from "@/features/database/components/CalendarPageMenu";
import { useT } from "@/i18n/useT";
import type { Page } from "@/types/entities";

interface DayPagesDialogProps {
  /** The day's date, written out; empty while the dialog is closed. */
  dateLabel: string;
  /** Every page on the day, or `null` while the dialog is closed. */
  pages: Page[] | null;
  isSaving: (pageId: string) => boolean;
  onChangeDate: (page: Page) => void;
  onClearDate: (page: Page) => void;
  onClose: () => void;
}

/** All the pages of one day: what "+N more" opens. Each can be opened or given another date. */
export function DayPagesDialog({
  dateLabel,
  pages,
  isSaving,
  onChangeDate,
  onClearDate,
  onClose,
}: DayPagesDialogProps) {
  const t = useT();
  const title = t("calendarView.dayDialog", { date: dateLabel });

  return (
    <Dialog open={pages !== null} onClose={onClose} aria-label={title}>
      <div className="p-5">
        <h2 className="text-foreground text-base font-semibold">{title}</h2>
        <ul className="mt-3 flex max-h-72 flex-col gap-1 overflow-y-auto">
          {pages?.map((page) => (
            <li
              key={page.id}
              className="border-border bg-card flex items-center gap-1 rounded border px-2 py-1 text-sm"
            >
              <ChipLink page={page} />
              <CalendarPageMenu
                page={page}
                disabled={isSaving(page.id)}
                onChangeDate={() => onChangeDate(page)}
                onClearDate={() => onClearDate(page)}
              />
            </li>
          ))}
        </ul>
        <div className="mt-5 flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {t("common.close")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
