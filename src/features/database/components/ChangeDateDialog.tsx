import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FIELD_CLASS } from "@/features/database/components/fieldClass";
import { useT } from "@/i18n/useT";
import { isValidDateKey } from "@/lib/dateKey";
import { cn } from "@/lib/utils";
import type { Page } from "@/types/entities";

interface ChangeDateDialogProps {
  /** The page whose date is being changed; `null` while the dialog is closed. */
  page: Page | null;
  /** Its date now, or `""` when it has none. */
  currentDate: string;
  onSave: (page: Page, dateKey: string) => void;
  onClose: () => void;
}

interface ChangeDateFormProps {
  page: Page;
  currentDate: string;
  onSave: (page: Page, dateKey: string) => void;
  onClose: () => void;
}

function ChangeDateForm({ page, currentDate, onSave, onClose }: ChangeDateFormProps) {
  const t = useT();
  const errorId = useId();
  const [value, setValue] = useState(currentDate);
  const [hasError, setHasError] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isValidDateKey(value)) {
      setHasError(true);
      return;
    }
    onSave(page, value);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="p-5">
      <h2 className="text-foreground text-base font-semibold">
        {t("calendarView.changeDateTitle", { title: page.title || t("common.untitled") })}
      </h2>
      <label className="text-muted-foreground mt-4 flex flex-col gap-1.5 text-xs">
        {t("calendarView.dateField")}
        <input
          type="date"
          value={value}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setHasError(false);
          }}
          className={cn(FIELD_CLASS, "text-sm")}
        />
      </label>
      {hasError && (
        <p id={errorId} role="alert" className="text-destructive mt-1.5 text-xs">
          {t("calendarView.invalidDate")}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm">
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}

/** Picks a new date for a page with the browser's own date field: the way to reschedule by keyboard. */
export function ChangeDateDialog({
  page,
  currentDate,
  onSave,
  onClose,
}: ChangeDateDialogProps) {
  const t = useT();
  return (
    <Dialog
      open={page !== null}
      onClose={onClose}
      aria-label={
        page
          ? t("calendarView.changeDateTitle", { title: page.title || t("common.untitled") })
          : t("calendarView.dateField")
      }
    >
      {/* Keyed by page, so each opening starts from that page's own date. */}
      {page && (
        <ChangeDateForm
          key={page.id}
          page={page}
          currentDate={currentDate}
          onSave={onSave}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}
