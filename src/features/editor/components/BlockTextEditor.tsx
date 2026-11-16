import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { blockTextAttributes, headingLevelOf } from "@/features/editor/blockTextAttributes";
import { SelectionToolbar } from "@/features/editor/components/SelectionToolbar";
import {
  WikilinkMenu,
  type WikilinkBlockStep,
  type WikilinkHeadingStep,
} from "@/features/editor/components/WikilinkMenu";
import {
  MissingLinkTarget,
  setMissingLinkTargets,
} from "@/features/editor/extensions/MissingLinkTarget";
import { SearchHighlight } from "@/features/editor/extensions/SearchHighlight";
import { useMissingBlockLinks } from "@/features/editor/useMissingBlockLinks";
import { replaceEditorContent } from "@/features/editor/replaceEditorContent";
import { focusEditorAt, type InitialFocus } from "@/features/editor/focusEditorAt";
import { pageLinkPath } from "@/features/editor/nodes/pageLinkNode";
import { createTextExtensions } from "@/features/editor/textExtensions";
import { useEditorFocus } from "@/features/editor/useEditorFocus";
import { usePageBlocks } from "@/features/editor/usePageBlocks";
import { usePageHeadings } from "@/features/editor/usePageHeadings";
import {
  findLinkTargetPage,
  suggestBlocks,
  suggestHeadings,
  suggestWikilinkPages,
  type BlockSuggestion,
} from "@/features/editor/wikilinkSuggestions";
import { historyDirection, useRunHistory } from "@/features/editor/useHistoryShortcuts";
import { useT } from "@/i18n/useT";
import type { PageEmbedContent } from "@/lib/embeds";
import { htmlToFindText } from "@/lib/findInPage";
import type { OutlineItem } from "@/lib/outline";
import { splitWikilinkQuery } from "@/lib/pageLink";
import type { PasteData } from "@/lib/paste";
import { opensInNewTab } from "@/lib/tabs";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/useEditorStore";
import { usePageStore } from "@/stores/usePageStore";
import { useTabsStore } from "@/stores/useTabsStore";
import type { BlockType, Page } from "@/types/entities";

export interface SlashState {
  open: boolean;
  query: string;
  coords?: { x: number; y: number };
}

interface WikilinkState {
  open: boolean;
  query: string;
  coords?: { x: number; y: number };
  range?: { from: number; to: number };
  /** Typed as `![[`: the choice embeds the page instead of linking to it. */
  isEmbed?: boolean;
}

export interface BlockTextEditorProps {
  blockId: string;
  html: string;
  placeholder?: string;
  className?: string;
  /** Only heading1/2/3 map to anything — everything else renders with no
   * heading role, same as a plain paragraph. */
  blockType?: BlockType;
  onChange: (html: string) => void;
  onEnter: () => void;
  onBackspaceEmpty: () => void;
  onArrowUp: () => void;
  onArrowDown: () => void;
  onSlashStateChange: (state: SlashState) => void;
  /** While the slash menu is open, arrow/enter/escape go here first. Return true to swallow the key. */
  onSlashKeyDown: (key: string) => boolean;
  onPaste?: (data: PasteData) => boolean;
  onEscape?: () => void;
  /** Focus the editor as soon as it exists. Left out, it never takes focus by itself. */
  initialFocus?: InitialFocus;
}

export function BlockTextEditor({
  blockId,
  html,
  placeholder,
  className,
  blockType,
  onChange,
  onEnter,
  onBackspaceEmpty,
  onArrowUp,
  onArrowDown,
  onSlashStateChange,
  onSlashKeyDown,
  onPaste,
  onEscape,
  initialFocus,
}: BlockTextEditorProps) {
  const { register } = useEditorFocus();
  const navigate = useNavigate();
  const t = useT();
  // Name announced for an empty block: its placeholder, or a generic one for list items.
  const contentLabel = t("editor.blockContent");
  const emptyLabel = placeholder ?? contentLabel;
  const pagesById = usePageStore((s) => s.pagesById);
  const missingBlockIds = useMissingBlockLinks();
  const [isEmpty, setIsEmpty] = useState(() => htmlToFindText(html) === "");
  const [wikilinkState, setWikilinkState] = useState<WikilinkState>({ open: false, query: "" });
  const [wikilinkActiveIndex, setWikilinkActiveIndex] = useState(0);
  const isSlashOpenRef = useRef(false);
  const isWikilinkOpenRef = useRef(false);
  // useEditor captures handlers once; the ref keeps paste on the latest callback.
  const editorRef = useRef<Editor | null>(null);
  // The last text this editor produced (or started with). A different `html` prop means the
  // block was changed from outside (find and replace, and its undo), not by typing here.
  const lastEmittedHtmlRef = useRef(html);
  const runHistory = useRunHistory();
  const runHistoryRef = useRef(runHistory);
  const onPasteRef = useRef(onPaste);
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onPasteRef.current = onPaste;
    onEscapeRef.current = onEscape;
    runHistoryRef.current = runHistory;
  });

  const allPages = wikilinkState.open ? Object.values(pagesById) : [];
  const matchingPages = suggestWikilinkPages(allPages, wikilinkState.query);
  // `[[Page#part` and `[[Page^part` are the heading and block steps, unless a page title itself
  // contains that text ("C# notes").
  const {
    title: linkTitle,
    heading: headingQuery,
    block: blockQuery,
  } = splitWikilinkQuery(wikilinkState.query);
  const isLinkStep = wikilinkState.open && matchingPages.length === 0;
  const isHeadingStep = isLinkStep && headingQuery !== null;
  const isBlockStep = isLinkStep && blockQuery !== null && !wikilinkState.isEmbed;
  const linkPage =
    isHeadingStep || isBlockStep ? findLinkTargetPage(allPages, linkTitle) : null;
  const pageHeadings = usePageHeadings(isHeadingStep ? (linkPage?.id ?? null) : null);
  const pageBlocks = usePageBlocks(isBlockStep ? (linkPage?.id ?? null) : null);
  const headingStep: WikilinkHeadingStep | null = isHeadingStep
    ? {
        page: linkPage,
        headings: pageHeadings.items,
        matches: suggestHeadings(pageHeadings.items, headingQuery ?? ""),
        isLoading: pageHeadings.isLoading,
      }
    : null;
  const blockMatches = useMemo(
    () => (isBlockStep ? suggestBlocks(pageBlocks.blocks, blockQuery ?? "") : []),
    [isBlockStep, pageBlocks.blocks, blockQuery],
  );
  const blockStep: WikilinkBlockStep | null = isBlockStep
    ? {
        page: linkPage,
        matches: blockMatches,
        isFiltered: (blockQuery ?? "").trim() !== "",
        isLoading: pageBlocks.isLoading,
      }
    : null;
  const optionCount = (headingStep ?? blockStep)?.matches.length ?? matchingPages.length;

  const headingLevel = headingLevelOf(blockType);

  const editor = useEditor({
    extensions: [
      ...createTextExtensions(),
      SearchHighlight.configure({ blockId }),
      MissingLinkTarget,
    ],
    content: html,
    editorProps: {
      attributes: blockTextAttributes({ isEmpty, emptyLabel, contentLabel, headingLevel }),
      handleClickOn: (_view, _pos, node, _nodePos, event) => {
        if (node.type.name === "pageLink" && typeof node.attrs.pageId === "string") {
          const path = pageLinkPath(node.attrs.pageId, node.attrs.blockId);
          if (opensInNewTab(event)) useTabsStore.getState().openTab(path);
          else navigate(path, { viewTransition: true });
          return true;
        }
        return false;
      },
      handlePaste: (view, event) => {
        const clipboard = event.clipboardData;
        if (!clipboard || !onPasteRef.current) return false;
        return onPasteRef.current({
          text: clipboard.getData("text/plain"),
          hasHtml: clipboard.types.includes("text/html"),
          isCodeEditor: clipboard.types.includes("vscode-editor-data"),
          files: Array.from(clipboard.files),
          isBlockEmpty: view.state.doc.textContent === "",
        } satisfies PasteData);
      },
      handleKeyDown: (view, event) => {
        // The block's own undo goes first; once it's empty, ⌘Z steps back through
        // structural edits (added/deleted/moved blocks) instead of doing nothing.
        const direction = historyDirection(event);
        if (direction) {
          const local = editorRef.current?.can();
          const hasLocalStep = direction === "undo" ? local?.undo() : local?.redo();
          if (hasLocalStep) return false;
          void runHistoryRef.current(direction);
          return true;
        }

        if (isWikilinkOpenRef.current) {
          if (event.key === "ArrowDown") {
            setWikilinkActiveIndex((i) => Math.min(i + 1, Math.max(optionCount - 1, 0)));
            return true;
          }
          if (event.key === "ArrowUp") {
            setWikilinkActiveIndex((i) => Math.max(i - 1, 0));
            return true;
          }
          if (event.key === "Enter") {
            if (headingStep) {
              const item = headingStep.matches[wikilinkActiveIndex];
              if (item && headingStep.page) selectHeading(headingStep.page, item);
            } else if (blockStep) {
              const item = blockStep.matches[wikilinkActiveIndex];
              if (item && blockStep.page) selectBlock(blockStep.page, item);
            } else {
              const page = matchingPages[wikilinkActiveIndex];
              if (page) selectWikilink(page);
            }
            return true;
          }
          if (event.key === "Escape") {
            if (headingStep || blockStep) returnToPageList();
            else closeWikilink();
            return true;
          }
        }

        if (isSlashOpenRef.current) {
          const handled = onSlashKeyDown(event.key);
          if (handled) return true;
        }

        if (event.key === "Escape" && onEscapeRef.current) {
          editorRef.current?.commands.blur();
          onEscapeRef.current();
          return true;
        }

        if (event.key === "Enter" && !event.shiftKey) {
          onEnter();
          return true;
        }
        if (event.key === "Backspace" && view.state.doc.textContent === "") {
          onBackspaceEmpty();
          return true;
        }
        const atStart = view.state.selection.from <= 1;
        const atEnd = view.state.selection.from >= view.state.doc.content.size - 1;
        if (event.key === "ArrowUp" && atStart) {
          onArrowUp();
          return true;
        }
        if (event.key === "ArrowDown" && atEnd) {
          onArrowDown();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => {
      const text = e.getText();
      setIsEmpty(text === "");
      const nextHtml = e.getHTML();
      lastEmittedHtmlRef.current = nextHtml;
      onChange(nextHtml);

      // Slash command — only meaningful at the very start of the block.
      if (text.startsWith("/")) {
        isSlashOpenRef.current = true;
        const coords = e.view.coordsAtPos(e.state.selection.from);
        onSlashStateChange({
          open: true,
          query: text.slice(1),
          coords: { x: coords.left, y: coords.bottom },
        });
      } else if (isSlashOpenRef.current) {
        isSlashOpenRef.current = false;
        onSlashStateChange({ open: false, query: "" });
      }

      // Wikilink — can trigger anywhere in the text, not just at the start.
      const { $from } = e.state.selection;
      const textBeforeCursor = $from.parent.textBetween(
        0,
        $from.parentOffset,
        undefined,
        "\ufffc",
      );
      const wikilinkMatch = /(!?)\[\[([^[\]]*)$/.exec(textBeforeCursor);
      if (wikilinkMatch) {
        isWikilinkOpenRef.current = true;
        setWikilinkActiveIndex(0);
        const coords = e.view.coordsAtPos(e.state.selection.from);
        const matchStart = $from.pos - wikilinkMatch[0].length;
        setWikilinkState({
          open: true,
          query: wikilinkMatch[2],
          coords: { x: coords.left, y: coords.bottom },
          range: { from: matchStart, to: $from.pos },
          isEmbed: wikilinkMatch[1] === "!",
        });
      } else if (isWikilinkOpenRef.current) {
        closeWikilink();
      }
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor || html === lastEmittedHtmlRef.current) return;
    lastEmittedHtmlRef.current = html;
    replaceEditorContent(editor, html);
    setIsEmpty(editor.getText() === "");
  }, [editor, html]);

  function closeWikilink() {
    isWikilinkOpenRef.current = false;
    setWikilinkState({ open: false, query: "" });
  }

  /**
   * `![[Page]]`: this block becomes the embed when nothing else is in it, otherwise the embed is
   * added right below, so the text around the trigger stays where it is.
   */
  function embedPage(content: PageEmbedContent) {
    const { range } = wikilinkState;
    closeWikilink();
    if (!editor || !range) return;
    editor.chain().focus().deleteRange(range).run();

    const store = useEditorStore.getState();
    const block = store.blocksById[blockId];
    if (!block) return;
    if (editor.getText().trim() === "") {
      void store.changeBlockType(blockId, "pageEmbed", { ...content });
    } else {
      void store.createBlock({
        pageId: block.pageId,
        type: "pageEmbed",
        content: { ...content },
        parentBlockId: block.parentBlockId,
        afterBlockId: blockId,
      });
    }
  }

  function selectWikilink(page: Page) {
    if (wikilinkState.isEmbed) {
      embedPage({ pageId: page.id });
      return;
    }
    const { range } = wikilinkState;
    closeWikilink();
    if (!editor || !range) return;
    editor
      .chain()
      .focus()
      .deleteRange(range)
      .insertPageLink({ pageId: page.id, title: page.title })
      .run();
  }

  function selectHeading(page: Page, item: OutlineItem) {
    if (wikilinkState.isEmbed) {
      embedPage({ pageId: page.id, headingBlockId: item.blockId });
      return;
    }
    const { range } = wikilinkState;
    closeWikilink();
    if (!editor || !range) return;
    editor
      .chain()
      .focus()
      .deleteRange(range)
      .insertPageLink({
        pageId: page.id,
        title: page.title,
        blockId: item.blockId,
        heading: item.text,
      })
      .run();
  }

  function selectBlock(page: Page, item: BlockSuggestion) {
    const { range } = wikilinkState;
    closeWikilink();
    if (!editor || !range) return;
    editor
      .chain()
      .focus()
      .deleteRange(range)
      .insertPageLink({
        pageId: page.id,
        title: page.title,
        blockId: item.blockId,
        heading: item.label,
        blockLink: true,
      })
      .run();
  }

  /** Escape in the heading or block step: drop the `#part` or `^part`, so `[[Page` lists pages again. */
  function returnToPageList() {
    const { range } = wikilinkState;
    if (!editor || !range) return;
    const separatorOffset = wikilinkState.query.search(/[#^]/);
    const separatorStart = range.from + "[[".length + separatorOffset;
    editor.chain().focus().deleteRange({ from: separatorStart, to: range.to }).run();
  }

  useEffect(() => {
    if (!editor) return;
    return register(blockId, () => focusEditorAt(editor, "end"));
  }, [editor, blockId, register]);

  const headingMissingHint = t("wikilink.headingMissing");
  const blockMissingHint = t("wikilink.blockMissing");
  useEffect(() => {
    if (!editor) return;
    setMissingLinkTargets(editor, {
      missing: missingBlockIds,
      hints: { heading: headingMissingHint, block: blockMissingHint },
    });
  }, [editor, missingBlockIds, headingMissingHint, blockMissingHint]);

  // Keeps role/aria-level/aria-label in sync with heading-level changes (slash-command conversion)
  // and with the empty/non-empty transition. setOptions patches the live editor; recreating it
  // would drop the caret and the undo history.
  useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        attributes: blockTextAttributes({ isEmpty, emptyLabel, contentLabel, headingLevel }),
      },
    });
  }, [editor, headingLevel, emptyLabel, contentLabel, isEmpty]);

  // Layout effect: the caret must exist before the gesture that mounted this editor ends (iOS opens
  // its keyboard only for focus inside the tap). Only the first value counts; a later change of
  // the prop must never pull focus away from where the reader is.
  const initialFocusRef = useRef(initialFocus);
  useLayoutEffect(() => {
    if (editor && initialFocusRef.current) focusEditorAt(editor, initialFocusRef.current);
  }, [editor]);

  return (
    <div className="relative min-w-0 flex-1">
      {isEmpty && placeholder && (
        <span className="text-text-faint pointer-events-none absolute inset-0 select-none">
          {placeholder}
        </span>
      )}
      <EditorContent editor={editor} className={cn("prose-block", className)} />
      {editor && <SelectionToolbar editor={editor} />}
      {wikilinkState.open && wikilinkState.coords && (
        <WikilinkMenu
          pages={matchingPages}
          query={wikilinkState.query}
          activeIndex={wikilinkActiveIndex}
          coords={wikilinkState.coords}
          onSelect={selectWikilink}
          onHoverIndex={setWikilinkActiveIndex}
          headingStep={headingStep}
          onSelectHeading={(item) => linkPage && selectHeading(linkPage, item)}
          blockStep={blockStep}
          onSelectBlock={(item) => linkPage && selectBlock(linkPage, item)}
        />
      )}
    </div>
  );
}
