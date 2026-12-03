# Checklists, find and replace, text blocks

Part of the [editor feature](../README.md).

## Checklist items: due date and priority

A checklist item (`ListItemView`, only when `block.type === "checklist"`) shows `TaskMetaControls` after its
text: a native date field and a priority menu. The values are stored on the block's content
(`{ html, checked, due?, priority? }`) through `applyTaskMeta` in `src/lib/tasks.ts`, which deletes a key
when it is cleared instead of storing `null`; typing keeps them because every text edit merges
`{ ...block.content, html }`. The controls are hidden until hover or focus while both values are empty
(always visible on touch screens) and wrap under the text on a narrow screen. A stored value that is not a
real `YYYY-MM-DD` date or a priority from 1 to 3 is ignored when read. The same controls appear on the
Tasks page; saving a page as a template removes the due dates (`api/templates.ts`).

## Find and replace in a page

`⌘/Ctrl + F` opens `FindBar` while a page is on screen (`useFindInPage` tells `useFindStore` which page that is; on other screens the browser's own find keeps working). Everything is computed from the **blocks**, not from the DOM:

- `src/lib/findInPage.ts` turns each block into its "find text" (`htmlToFindText`: one character per ProseMirror position, a wikilink chip is one atom, code is its source), lists blocks in reading order and returns `{ blockId, start, end, occurrence }` matches through the Arabic-aware folding in `normalizeText.ts`. `useFindInPage` recomputes the list whenever the blocks or the query change, and scrolls to the active match only when the query, an option or the position changes, never while a block is edited.
- **Highlighting:** the `SearchHighlight` extension (one per text editor, configured with its `blockId`) draws `.find-match` / `.find-match-active` decorations from the store; `findTextOffsets.ts` maps find-text offsets to document positions. The code block draws its matches on a layer behind the syntax-coloured text (`splitAtRanges`). Nothing is written into the stored text.
- **Replace** (`findActions.ts`): `replaceInPage.ts` rewrites each affected block on a headless Tiptap document (`HtmlReplacer`), so formatting is kept and the replacement is always plain text; code blocks are replaced in the source string. The new content goes through `updateBlockContent` and is recorded as **one** `editorHistory` step (`history.replace` / `history.replaceAll`). Mounted editors follow: `BlockTextEditor` remembers the last HTML it produced and swaps its document (`replaceEditorContent`) when the `html` prop becomes something else, which also resets that block's own typing undo.
- **Why the store keeps unsaved text:** the editor now reads `html` back from the store, so `useEditorStore` must never hold older text than the editor shows. It numbers every edit and ignores an API copy of a block (save response, reload after adding a block, move) while that block has edits not yet saved (`keepUnsavedContent`).
- Not searched: table cells, board cards and math blocks. Undoing a replace restores whole blocks, so text typed into one of them in between is lost.

## Text blocks: an editor only when needed

A Tiptap editor per block was the largest cost of a long page (500 blocks mounted 520 editors). The three views that show block text (`TextBlockView`, `ListItemView`, `ToggleBlockView`) now render `LazyBlockText`, which draws the stored text as plain markup and creates the `BlockTextEditor` only when somebody needs to edit it. Once created, the editor stays until the page closes, because its caret and undo history belong to it.

- **`StaticBlockText`** shows `toStaticBlockHtml(html)` (`src/lib/staticBlockHtml.ts`: `sanitizeRichText`, then the shape the editor draws, i.e. bare text wrapped in `<p>`, an empty paragraph given a `<br>`, no whitespace between paragraphs). It carries the editor's classes, `role="textbox"`, `dir="auto"` and the heading role and level, so the swap does not move the page: 52 blocks of every text type were compared before and after the swap at desktop and phone width, in LTR and RTL, with no shift. The text box rules Tiptap injects are mirrored in `.block-text-static` (`src/index.css`).
- **What starts an editor:** a click (the caret lands where the person clicked, through `posAtCoords`; a click that ends a text selection does not), keyboard focus (Tab) and Enter or Space on the text. It runs inside the event with `flushSync` and `initialFocus`, so the editor has focus before the gesture ends, which iOS needs to open its keyboard (not tested on a device).
- **Focus by block id keeps working** (Enter to create a block, arrow keys, "continue writing", find-in-page): a block without an editor registers a focus callback in `useEditorFocus` that mounts the editor with the caret at the end; the editor replaces it when it exists.
- **Wikilink chips** in static text are opened by event delegation (`data-page-link`), to the same address as in the editor (`pageLinkPath`).
- **Find in page** draws its highlights with an editor extension, so a block that has a match is given an editor, without taking focus, when it is on or near the screen (`useNearViewport`, 400 px margin) and at once when it holds the current match. The editor stays after the search is closed.
- **Accessible name:** `blockTextAttributes` is the one place that decides the attributes of the text element for both the editor and the static text. A heading is named by its own text and has an `aria-label` only while empty; every other block is a text box, which is never named by its content, so it always has one (its placeholder while empty, "Block content" otherwise). This also fixed an axe failure (`aria-input-field-name`) that the live editor had.
- Not covered: the static text has no selection toolbar and cannot be pasted into until it becomes an editor (a click does that); a Tab stop is still one per block, as before.
