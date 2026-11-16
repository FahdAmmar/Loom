import { useEffect, useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

import { useT } from "@/i18n/useT";
import {
  AliasError,
  type AliasErrorCode,
  MAX_ALIAS_LENGTH,
  MAX_ALIASES,
  normalizeAliases,
} from "@/lib/aliases";
import { usePageStore } from "@/stores/usePageStore";
import type { Page } from "@/types/entities";

interface PageAliasesProps {
  page: Pick<Page, "id" | "title" | "aliases">;
}

const ERROR_KEYS = {
  empty: "alias.empty",
  "too-long": "alias.tooLong",
  duplicate: "alias.duplicate",
  limit: "alias.limit",
} as const satisfies Record<AliasErrorCode, string>;

export function PageAliases({ page }: PageAliasesProps) {
  const t = useT();
  const setPageAliases = usePageStore((s) => s.setPageAliases);
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isAdding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [errorCode, setErrorCode] = useState<AliasErrorCode | null>(null);

  const aliases = page.aliases ?? [];

  // The field only exists after a click on "+ Alias", so focusing it is the expected next step.
  useEffect(() => {
    if (isAdding) inputRef.current?.focus();
  }, [isAdding]);

  /** Returns true when the draft was saved, so a blur knows whether it may close the field. */
  function submitDraft(): boolean {
    if (!draft.trim()) return false;
    try {
      setPageAliases(page.id, normalizeAliases([...aliases, draft], page.title));
    } catch (error) {
      if (!(error instanceof AliasError)) throw error;
      setErrorCode(error.code);
      return false;
    }
    setDraft("");
    setErrorCode(null);
    return true;
  }

  function closeInput() {
    setAdding(false);
    setDraft("");
    setErrorCode(null);
  }

  function removeAlias(alias: string) {
    setPageAliases(
      page.id,
      aliases.filter((existing) => existing !== alias),
    );
  }

  return (
    <ul aria-label={t("alias.label")} className="mt-2 flex flex-wrap items-center gap-1.5">
      {aliases.map((alias) => (
        <li
          key={alias}
          className="border-border text-muted-foreground inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
        >
          <span dir="auto">{alias}</span>
          <button
            type="button"
            onClick={() => removeAlias(alias)}
            aria-label={t("alias.remove", { name: alias })}
            className="hover:bg-foreground/10 -my-1 -ms-1 -me-2 flex size-6 items-center justify-center rounded-full"
          >
            <X className="size-2.5" />
          </button>
        </li>
      ))}

      <li className="flex flex-col gap-1">
        {isAdding ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setErrorCode(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitDraft();
              } else if (e.key === "Backspace" && draft === "" && aliases.length > 0) {
                const last = aliases[aliases.length - 1];
                if (last !== undefined) removeAlias(last);
              } else if (e.key === "Escape") {
                closeInput();
              }
            }}
            onBlur={() => {
              if (!draft.trim() || submitDraft()) closeInput();
            }}
            dir="auto"
            placeholder={t("alias.placeholder")}
            aria-label={t("alias.placeholder")}
            aria-invalid={errorCode !== null}
            aria-describedby={errorCode ? errorId : undefined}
            className="border-border focus-visible:border-ring w-44 rounded-full border bg-transparent px-2.5 py-0.5 text-xs outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="text-text-faint hover:bg-accent hover:text-accent-foreground border-border flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-xs"
          >
            <Plus className="size-3" />
            {t("alias.add")}
          </button>
        )}
        {errorCode && (
          <p id={errorId} role="alert" className="text-destructive text-xs">
            {t(ERROR_KEYS[errorCode], {
              max: errorCode === "limit" ? MAX_ALIASES : MAX_ALIAS_LENGTH,
            })}
          </p>
        )}
      </li>
    </ul>
  );
}
