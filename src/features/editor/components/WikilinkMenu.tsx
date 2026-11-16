import { AlignLeft, ChevronRight, FileText, Heading } from "lucide-react";

import type { BlockSuggestion } from "@/features/editor/wikilinkSuggestions";
import { useT } from "@/i18n/useT";
import { aliasMatchedBy } from "@/lib/aliases";
import type { OutlineItem } from "@/lib/outline";
import { cn } from "@/lib/utils";
import type { Page } from "@/types/entities";

/** The second step of the menu: the headings of one page, after `[[Page#`. */
export interface WikilinkHeadingStep {
  /** The page the typed name stands for, or null when no page matches it. */
  page: Page | null;
  /** Every heading of that page. */
  headings: OutlineItem[];
  /** The headings that fit what was typed after `#`, in page order. */
  matches: OutlineItem[];
  isLoading: boolean;
}

/** The third step of the menu: the blocks of one page, after `[[Page^`. */
export interface WikilinkBlockStep {
  /** The page the typed name stands for, or null when no page matches it. */
  page: Page | null;
  /** The blocks that fit what was typed after `^`, in page order, capped. */
  matches: BlockSuggestion[];
  /** Something was typed after `^`, so an empty list means "no match", not "no text". */
  isFiltered: boolean;
  isLoading: boolean;
}

interface WikilinkMenuProps {
  pages: Page[];
  /** What was typed after `[[`; used to show which alias a page was found by. */
  query: string;
  activeIndex: number;
  coords: { x: number; y: number };
  onSelect: (page: Page) => void;
  onHoverIndex: (index: number) => void;
  /** Set once the text has a `#`: the menu then lists headings instead of pages. */
  headingStep?: WikilinkHeadingStep | null;
  onSelectHeading?: (item: OutlineItem) => void;
  /** Set once the text has a `^`: the menu then lists blocks. */
  blockStep?: WikilinkBlockStep | null;
  onSelectBlock?: (item: BlockSuggestion) => void;
}

const OPTION_CLASS = "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-start text-sm";
const INDENT_BASE_PX = 8;
const INDENT_STEP_PX = 10;

function optionStateClass(isActive: boolean): string {
  return isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground";
}

function Notice({ children }: { children: string }) {
  return <p className="text-muted-foreground px-2 py-1.5 text-sm">{children}</p>;
}

function headingNotice(step: WikilinkHeadingStep, t: ReturnType<typeof useT>): string | null {
  if (!step.page) return t("wikilink.noMatch");
  if (step.isLoading) return t("wikilink.loadingHeadings");
  if (step.headings.length === 0) return t("wikilink.noHeadings");
  if (step.matches.length === 0) return t("wikilink.noMatchingHeading");
  return null;
}

function blockNotice(step: WikilinkBlockStep, t: ReturnType<typeof useT>): string | null {
  if (!step.page) return t("wikilink.noMatch");
  if (step.isLoading) return t("wikilink.loadingBlocks");
  if (step.matches.length > 0) return null;
  return step.isFiltered ? t("wikilink.noMatchingBlock") : t("wikilink.noBlocks");
}

export function WikilinkMenu({
  pages,
  query,
  activeIndex,
  coords,
  onSelect,
  onHoverIndex,
  headingStep,
  onSelectHeading,
  blockStep,
  onSelectBlock,
}: WikilinkMenuProps) {
  const t = useT();
  const stepPage = (headingStep ?? blockStep)?.page ?? null;
  const notice = headingStep
    ? headingNotice(headingStep, t)
    : blockStep
      ? blockNotice(blockStep, t)
      : pages.length === 0
        ? t("wikilink.noMatch")
        : null;
  const label = stepPage
    ? t(headingStep ? "wikilink.headings" : "wikilink.blocks", { page: stepPage.title })
    : t("wikilink.label");

  return (
    <div
      className="border-border bg-popover text-popover-foreground fixed z-50 max-h-72 w-64 overflow-y-auto rounded-md border p-1 shadow-md"
      style={{ left: coords.x, top: coords.y + 6 }}
    >
      {stepPage && (
        <p
          dir="auto"
          className="text-text-faint flex items-center gap-1 px-2 pt-1 pb-1.5 text-xs"
        >
          <span className="truncate">{stepPage.title}</span>
          <ChevronRight className="size-3 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        </p>
      )}
      {notice && <Notice>{notice}</Notice>}
      {!notice && (
        <div
          // A native <select> can't render icon+label rows, can't be positioned
          // at the text cursor, and can't stay open while filtering as you type —
          // role="listbox" is the documented WAI-ARIA pattern for exactly this.
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
          role="listbox"
          aria-label={label}
        >
          {headingStep
            ? headingStep.matches.map((item, index) => (
                <button
                  key={item.blockId}
                  type="button"
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
                  role="option"
                  aria-selected={index === activeIndex}
                  aria-label={t("wikilink.headingLabel", {
                    level: item.level,
                    heading: item.text,
                  })}
                  onMouseEnter={() => onHoverIndex(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelectHeading?.(item);
                  }}
                  // Deeper headings sit further in, so the list reads like the page's outline.
                  style={{
                    paddingInlineStart: INDENT_BASE_PX + (item.level - 1) * INDENT_STEP_PX,
                  }}
                  className={cn(OPTION_CLASS, optionStateClass(index === activeIndex))}
                >
                  <Heading className="size-3.5 shrink-0" aria-hidden="true" />
                  <span dir="auto" className="truncate">
                    {item.text}
                  </span>
                </button>
              ))
            : blockStep
              ? blockStep.matches.map((item, index) => (
                  <button
                    key={item.blockId}
                    type="button"
                    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
                    role="option"
                    aria-selected={index === activeIndex}
                    title={item.label}
                    onMouseEnter={() => onHoverIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectBlock?.(item);
                    }}
                    className={cn(OPTION_CLASS, optionStateClass(index === activeIndex))}
                  >
                    <AlignLeft className="size-3.5 shrink-0" aria-hidden="true" />
                    <span dir="auto" className="truncate">
                      {item.label}
                    </span>
                  </button>
                ))
              : pages.map((page, index) => (
                  <button
                    key={page.id}
                    type="button"
                    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseEnter={() => onHoverIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelect(page);
                    }}
                    className={cn(OPTION_CLASS, optionStateClass(index === activeIndex))}
                  >
                    <FileText className="size-3.5 shrink-0" />
                    <span className="truncate">{page.title}</span>
                    {aliasMatchedBy(page, query) && (
                      <span
                        dir="auto"
                        className="text-text-faint ms-auto max-w-[40%] truncate text-xs"
                      >
                        {aliasMatchedBy(page, query)}
                      </span>
                    )}
                  </button>
                ))}
        </div>
      )}
    </div>
  );
}
