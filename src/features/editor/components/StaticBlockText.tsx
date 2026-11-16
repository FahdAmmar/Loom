import { useMemo, type KeyboardEvent, type MouseEvent, type Ref } from "react";
import { useNavigate } from "react-router";

import { blockTextAttributes, headingLevelOf } from "@/features/editor/blockTextAttributes";
import type { InitialFocus } from "@/features/editor/focusEditorAt";
import { pageLinkPath } from "@/features/editor/nodes/pageLinkNode";
import { useMissingBlockLinks } from "@/features/editor/useMissingBlockLinks";
import { useT } from "@/i18n/useT";
import { markMissingLinkTargets } from "@/lib/blockLink";
import { htmlToFindText } from "@/lib/findInPage";
import { toStaticBlockHtml } from "@/lib/staticBlockHtml";
import { opensInNewTab } from "@/lib/tabs";
import { cn } from "@/lib/utils";
import { useTabsStore } from "@/stores/useTabsStore";
import type { BlockType } from "@/types/entities";

interface StaticBlockTextProps {
  html: string;
  placeholder?: string;
  /** Name announced while the block is empty. */
  emptyLabel: string;
  /** Name announced for a block that has text (headings are named by their text instead). */
  contentLabel: string;
  className?: string;
  blockType?: BlockType;
  ref?: Ref<HTMLDivElement>;
  /** The reader wants to edit: mount the editor and put the caret here. */
  onActivate: (focus: InitialFocus) => void;
}

/** Tab and screen-reader focus count; a mouse or touch press is followed by a click instead. */
function isKeyboardFocus(element: HTMLElement): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/** Dragging across text to copy it ends in a click too; that must not swap in the editor. */
function isSelectingText(root: HTMLElement): boolean {
  const selection = window.getSelection();
  return Boolean(selection && !selection.isCollapsed && root.contains(selection.anchorNode));
}

/**
 * A block's text as plain markup, with no editor behind it. Takes the same space and carries the
 * same classes and ARIA as the live editor, so swapping one for the other does not move the page.
 * Most blocks of a long page never need more than this.
 */
export function StaticBlockText({
  html,
  placeholder,
  emptyLabel,
  contentLabel,
  className,
  blockType,
  ref,
  onActivate,
}: StaticBlockTextProps) {
  const navigate = useNavigate();
  const t = useT();
  const missingBlockIds = useMissingBlockLinks();
  const headingMissingHint = t("wikilink.headingMissing");
  const blockMissingHint = t("wikilink.blockMissing");
  const markup = useMemo(
    () => ({
      __html: markMissingLinkTargets(toStaticBlockHtml(html), missingBlockIds, {
        heading: headingMissingHint,
        block: blockMissingHint,
      }),
    }),
    [html, missingBlockIds, headingMissingHint, blockMissingHint],
  );
  const isEmpty = useMemo(() => htmlToFindText(html) === "", [html]);
  // `class` is the editor's spelling; React wants `className`.
  const { class: rootClass, ...attributes } = blockTextAttributes({
    isEmpty,
    emptyLabel,
    contentLabel,
    headingLevel: headingLevelOf(blockType),
  });

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented) return;
    const chip =
      event.target instanceof Element ? event.target.closest("[data-page-link]") : null;
    const pageId = chip?.getAttribute("data-page-id");
    if (pageId) {
      const path = pageLinkPath(pageId, chip?.getAttribute("data-target-block"));
      if (opensInNewTab(event)) useTabsStore.getState().openTab(path);
      else navigate(path, { viewTransition: true });
      return;
    }
    if (isSelectingText(event.currentTarget)) return;
    onActivate({ x: event.clientX, y: event.clientY });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onActivate("end");
  }

  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      {isEmpty && placeholder && (
        <span className="text-text-faint pointer-events-none absolute inset-0 select-none">
          {placeholder}
        </span>
      )}
      <div className={cn("prose-block", className)}>
        <div
          // Same role as the live editor (Tiptap gives it role="textbox"), so assistive technology
          // meets one element before and after the swap; a heading's own role in `attributes`
          // replaces it. Rich text cannot be an <input> or <textarea>.
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
          role="textbox"
          {...attributes}
          tabIndex={0}
          className={cn(rootClass, "block-text-static")}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          onFocus={(event) => isKeyboardFocus(event.currentTarget) && onActivate("start")}
          dangerouslySetInnerHTML={markup}
        />
      </div>
    </div>
  );
}
