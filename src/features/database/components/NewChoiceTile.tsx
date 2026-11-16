import { Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { planNewChoices, type NewChoicesPlan } from "@/features/database/boardUtils";
import { FIELD_CLASS } from "@/features/database/components/fieldClass";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import { MAX_OPTIONS } from "@/lib/properties";

type NewChoiceError = Extract<NewChoicesPlan, { error: string }>["error"];

const ERROR_KEYS = {
  empty: "boardView.choiceEmpty",
  duplicate: "boardView.choiceDuplicate",
  limit: "boardView.choiceLimit",
} as const satisfies Record<NewChoiceError, MessageKey>;

const TILE_CLASS = "flex w-64 shrink-0 self-start";

interface NewChoiceTileProps {
  /** Every choice the board has, so a name that is already one is refused. */
  existing: string[];
  /** Saves the names. Resolves to whether it worked; the caller says why not. */
  onAdd: (choices: string[]) => Promise<boolean>;
}

/** The end of the board's columns: a button that opens a small form for a new choice (column). */
export function NewChoiceTile({ existing, onAdd }: NewChoiceTileProps) {
  const t = useT();
  const errorId = useId();
  const [isOpen, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<NewChoiceError | null>(null);
  const [isSaving, setSaving] = useState(false);

  // The form only exists because the reader asked for it, so focus moves into it; and back to the
  // button that opened it when it closes, so the keyboard does not lose its place.
  const opener = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    if (isOpen) {
      field.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      opener.current?.focus();
    }
  }, [isOpen]);

  function close() {
    returnFocus.current = true;
    setOpen(false);
    setText("");
    setError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSaving) return;
    const plan = planNewChoices(existing, text);
    if ("error" in plan) {
      setError(plan.error);
      return;
    }

    setSaving(true);
    const saved = await onAdd(plan.choices);
    setSaving(false);
    if (saved) close(); // otherwise the text stays, so it can be sent again
  }

  if (!isOpen) {
    return (
      <button
        ref={opener}
        type="button"
        onClick={() => setOpen(true)}
        className={`${TILE_CLASS} border-border text-text-faint hover:text-foreground hover:bg-accent focus-visible:ring-ring items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-xs outline-none focus-visible:ring-2`}
      >
        <Plus className="size-3.5" aria-hidden="true" />
        {t("boardView.newChoice")}
      </button>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      className={`${TILE_CLASS} bg-muted/40 flex-col gap-2 rounded-lg p-2`}
    >
      <input
        ref={field}
        type="text"
        dir="auto"
        value={text}
        maxLength={200}
        placeholder={t("boardView.newChoicePlaceholder")}
        aria-label={t("boardView.newChoiceLabel")}
        aria-invalid={error !== null}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
        className={`${FIELD_CLASS} w-full`}
      />
      {error && (
        <p id={errorId} role="alert" className="text-destructive px-0.5 text-xs">
          {t(ERROR_KEYS[error], { max: MAX_OPTIONS })}
        </p>
      )}
      <div className="flex items-center gap-1">
        <Button type="submit" size="sm" disabled={isSaving}>
          {t("boardView.addChoice")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={close}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
