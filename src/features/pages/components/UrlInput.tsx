import { Pencil } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { useT } from "@/i18n/useT";
import { getUrlHost, normalizeWebUrl } from "@/lib/url";
import type { PageProperty } from "@/types/entities";

interface UrlInputProps {
  property: PageProperty;
  onChange: (value: string | null) => void;
}

/**
 * A web address: its host as a link that opens in a new tab, and a pencil to change it. An empty
 * property, or one being edited, is a plain field. Only an http(s) address is ever saved.
 */
export function UrlInput({ property, onChange }: UrlInputProps) {
  const t = useT();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const stored = typeof property.value === "string" ? property.value : "";
  // Checked again here, so a value that came from an imported file is never turned into a link.
  const href = stored ? normalizeWebUrl(stored) : null;
  const [isEditing, setEditing] = useState(false);
  const [draft, setDraft] = useState(stored);
  const [hasError, setError] = useState(false);

  useEffect(() => {
    if (isEditing) inputRef.current?.focus();
  }, [isEditing]);

  function startEditing() {
    setDraft(stored);
    setError(false);
    setEditing(true);
  }

  function cancel() {
    setDraft(stored);
    setError(false);
    setEditing(false);
  }

  function commit() {
    const trimmed = draft.trim();
    if (trimmed === "") {
      setError(false);
      setEditing(false);
      if (stored !== "") onChange(null);
      return;
    }
    const next = normalizeWebUrl(trimmed);
    if (next === null) {
      setError(true);
      return;
    }
    setError(false);
    setEditing(false);
    if (next !== stored) onChange(next);
  }

  if (!isEditing && stored !== "") {
    return (
      <div className="flex min-w-0 items-center gap-1">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={href}
            aria-label={t("properties.openLink", { host: getUrlHost(href) })}
            className="text-primary focus-visible:ring-ring min-w-0 truncate rounded text-sm underline-offset-2 outline-none hover:underline focus-visible:ring-2"
          >
            {getUrlHost(href)}
          </a>
        ) : (
          <span dir="auto" className="text-foreground min-w-0 truncate text-sm">
            {stored}
          </span>
        )}
        <button
          type="button"
          onClick={startEditing}
          aria-label={t("properties.editLink", { name: property.key })}
          className="text-text-faint hover:text-foreground focus-visible:ring-ring flex size-6 shrink-0 items-center justify-center rounded outline-none focus-visible:ring-2"
        >
          <Pencil className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <input
        ref={inputRef}
        type="url"
        inputMode="url"
        dir="auto"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(false);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") cancel();
        }}
        placeholder={t("properties.urlPlaceholder")}
        aria-label={property.key}
        aria-invalid={hasError}
        aria-describedby={hasError ? errorId : undefined}
        className="text-foreground placeholder:text-text-faint w-full bg-transparent text-sm outline-none"
      />
      {hasError && (
        <p id={errorId} role="alert" className="text-destructive text-xs">
          {t("properties.urlInvalid")}
        </p>
      )}
    </div>
  );
}
