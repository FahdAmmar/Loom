import { Check, FileText } from "lucide-react";
import { useId, useMemo, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { suggestWikilinkPages } from "@/features/editor/wikilinkSuggestions";
import { useT } from "@/i18n/useT";
import { MAX_RELATION_PAGES } from "@/lib/relations";
import { usePageStore } from "@/stores/usePageStore";

/** How many matching pages the list shows at once; typing narrows it. */
const PICKER_LIMIT = 30;

interface RelationPickerDialogProps {
  open: boolean;
  onClose: () => void;
  /** The property's name, for the dialog's title. */
  propertyName: string;
  /** The page that owns the property; it cannot be linked to itself. */
  rowPageId: string;
  /** Ids already in the relation, available or not. */
  chosenIds: readonly string[];
  /** Called with the new full list. */
  onChange: (ids: string[]) => void;
}

export function RelationPickerDialog({
  open,
  onClose,
  propertyName,
  ...rest
}: RelationPickerDialogProps) {
  const t = useT();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      aria-label={t("relation.choose", { name: propertyName })}
    >
      {/* Mounted only while open, so each opening starts with an empty search. */}
      {open && <PickerBody propertyName={propertyName} onClose={onClose} {...rest} />}
    </Dialog>
  );
}

function PickerBody({
  onClose,
  propertyName,
  rowPageId,
  chosenIds,
  onChange,
}: Omit<RelationPickerDialogProps, "open">) {
  const t = useT();
  const listId = useId();
  const pagesById = usePageStore((state) => state.pagesById);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const candidates = useMemo(
    () => Object.values(pagesById).filter((page) => page.id !== rowPageId),
    [pagesById, rowPageId],
  );
  const matches = useMemo(
    () => suggestWikilinkPages(candidates, query, PICKER_LIMIT),
    [candidates, query],
  );
  const isFull = chosenIds.length >= MAX_RELATION_PAGES;

  function toggle(pageId: string) {
    if (chosenIds.includes(pageId)) onChange(chosenIds.filter((id) => id !== pageId));
    else if (!isFull) onChange([...chosenIds, pageId]);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(Math.min(activeIndex + 1, matches.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(Math.max(activeIndex - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const page = matches[activeIndex];
      if (page) toggle(page.id);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <h2 className="text-base font-semibold">
        {t("relation.choose", { name: propertyName })}
      </h2>
      <input
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={matches.length > 0 ? `${listId}-${activeIndex}` : undefined}
        aria-label={t("relation.search")}
        placeholder={t("relation.search")}
        value={query}
        dir="auto"
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
        }}
        onKeyDown={handleKeyDown}
        className="border-border focus-visible:border-ring rounded-md border bg-transparent px-3 py-2 text-sm outline-none"
      />
      <div
        id={listId}
        // The input keeps focus and names the active option; a native <select> cannot show
        // icon and title rows or stay open while filtering. See WikilinkMenu for the same pattern.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="listbox"
        aria-multiselectable="true"
        aria-label={t("relation.choose", { name: propertyName })}
        className="-mx-1 max-h-72 overflow-y-auto"
      >
        {matches.map((page, index) => {
          const isChosen = chosenIds.includes(page.id);
          return (
            <button
              key={page.id}
              type="button"
              tabIndex={-1}
              id={`${listId}-${index}`}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
              role="option"
              aria-selected={isChosen}
              aria-disabled={!isChosen && isFull}
              onClick={() => toggle(page.id)}
              onMouseMove={() => setActiveIndex(index)}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-start text-sm ${
                index === activeIndex ? "bg-muted" : ""
              }`}
            >
              <Check
                aria-hidden="true"
                className={`size-4 shrink-0 ${isChosen ? "opacity-100" : "opacity-0"}`}
              />
              <span aria-hidden="true" className="shrink-0">
                {page.icon ?? <FileText className="size-4" />}
              </span>
              <span dir="auto" className="min-w-0 truncate">
                {page.title || t("common.untitled")}
              </span>
            </button>
          );
        })}
      </div>
      {matches.length === 0 && (
        <p className="text-muted-foreground text-sm">{t("relation.noMatch")}</p>
      )}
      {matches.length === PICKER_LIMIT && (
        <p className="text-muted-foreground text-xs">
          {t("relation.moreHint", { count: PICKER_LIMIT })}
        </p>
      )}
      {isFull && (
        <output className="text-muted-foreground text-xs">
          {t("relation.limit", { count: MAX_RELATION_PAGES })}
        </output>
      )}
      <Button type="button" variant="outline" size="sm" className="self-end" onClick={onClose}>
        {t("common.close")}
      </Button>
    </div>
  );
}
