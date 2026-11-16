import { ChevronLeft, FileText, Heading } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { suggestWikilinkPages } from "@/features/editor/wikilinkSuggestions";
import { usePageHeadings } from "@/features/editor/usePageHeadings";
import { useT } from "@/i18n/useT";
import type { PageEmbedContent } from "@/lib/embeds";
import { cn } from "@/lib/utils";
import { usePageStore } from "@/stores/usePageStore";
import type { Page } from "@/types/entities";

const OPTION_CLASS =
  "hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-start text-sm focus-visible:ring-2 focus-visible:outline-none";
const INDENT_BASE_PX = 8;
const INDENT_STEP_PX = 10;

interface PageEmbedPickerProps {
  /** The page being edited; embedding it in itself is never offered. */
  hostPageId: string | undefined;
  onPick: (content: PageEmbedContent) => void;
  onBackspaceEmpty?: () => void;
}

/**
 * The state of a new embed block: choose a page, then the whole page or one of its headings.
 * The `![[` menu is the quick path for the same choice; this one is for the slash menu.
 */
export function PageEmbedPicker({
  hostPageId,
  onPick,
  onBackspaceEmpty,
}: PageEmbedPickerProps) {
  const t = useT();
  const pagesById = usePageStore((s) => s.pagesById);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Page | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const headings = usePageHeadings(chosen?.id ?? null);

  const matches = useMemo(() => {
    const candidates = Object.values(pagesById).filter((page) => page.id !== hostPageId);
    return suggestWikilinkPages(candidates, query);
  }, [pagesById, hostPageId, query]);

  // The block was just made from the slash menu, so the next thing the reader does is choose.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  if (chosen) {
    return (
      <div className="border-border flex flex-col gap-1 rounded-lg border border-dashed p-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setChosen(null)}
            aria-label={t("pageEmbed.back")}
            className="text-muted-foreground hover:bg-secondary focus-visible:ring-ring flex size-7 shrink-0 items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none"
          >
            <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </button>
          <p dir="auto" className="text-muted-foreground truncate text-sm">
            {t("pageEmbed.chooseContent", { page: chosen.title || t("common.untitled") })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onPick({ pageId: chosen.id })}
          className={OPTION_CLASS}
        >
          <FileText className="size-3.5 shrink-0" aria-hidden="true" />
          {t("pageEmbed.wholePage")}
        </button>
        {headings.items.map((item) => (
          <button
            key={item.blockId}
            type="button"
            onClick={() => onPick({ pageId: chosen.id, headingBlockId: item.blockId })}
            style={{ paddingInlineStart: INDENT_BASE_PX + (item.level - 1) * INDENT_STEP_PX }}
            className={OPTION_CLASS}
          >
            <Heading className="size-3.5 shrink-0" aria-hidden="true" />
            <span dir="auto" className="truncate">
              {item.text}
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="border-border flex flex-col gap-1 rounded-lg border border-dashed p-2">
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && matches[0]) setChosen(matches[0]);
          if (event.key === "Backspace" && query === "") onBackspaceEmpty?.();
        }}
        placeholder={t("pageEmbed.choose")}
        aria-label={t("pageEmbed.search")}
        dir="auto"
        className="border-border focus-visible:border-ring rounded-md border bg-transparent px-2.5 py-1.5 text-sm outline-none"
      />
      {matches.length === 0 ? (
        <p className="text-muted-foreground px-2 py-1.5 text-sm">{t("pageEmbed.noMatch")}</p>
      ) : (
        <ul className="flex flex-col">
          {matches.map((page) => (
            <li key={page.id}>
              <button
                type="button"
                onClick={() => setChosen(page)}
                className={cn(OPTION_CLASS, "text-muted-foreground")}
              >
                <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                <span dir="auto" className="truncate">
                  {page.title || t("common.untitled")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
