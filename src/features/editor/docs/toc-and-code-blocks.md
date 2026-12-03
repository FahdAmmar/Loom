# Table-of-contents and code blocks

Part of the [editor feature](../README.md).

## Table-of-contents block and the code block's options

**Table of contents (`"toc"`).** `TocBlockView` stores nothing (`content: {}`): it
derives its list from the page's headings with `getOutline` on every render, the
same function the "On this page" panel uses, so it can never be stale. The list
itself (`OutlineList`: indentation, `aria-current`, smooth scroll or instant under
`prefers-reduced-motion`) is shared by `PageOutline` and the block. The Markdown
export leaves the block out; the HTML export passes `tocAsList` to `pageToMarkdown`
and gets a nested list of the headings. There is no depth setting.

**Code block.** The content is `{ code, language, showLineNumbers?, wrap? }` and the
view always sends all of it (the store replaces content; `BlockRow` merges). Wrap is
on unless `wrap === false`. Three things must stay true or the layers drift apart:

- The textarea, the highlighted layer and the line-number gutter share `TEXT_METRICS`
  (font, size, `leading-normal`, vertical padding).
- A hidden copy of the text (the highlighted layer, or an invisible plain one) sets
  the block's height, and the textarea fills it (`h-full`). There is no manual resize:
  one used to keep a stale height after an option changed.
- Layers are `overflow-hidden` only while lines wrap. A clipped layer does not widen
  its grid column, so unwrapped code could never scroll sideways.

With line numbers on, lines do not wrap (wrapped lines would break "one number per
line"); the gutter sits outside the scrolling area so it stays put. Languages live in
`CODE_LANGUAGES` (`lib/highlightCode.ts`), each a lazy import; a test highlights a
sample in every one of them, so a wrong import path fails.

**Heading links (`[[Page#Heading]]`).** After `[[Page#` the menu lists that page's
headings (`suggestHeadings`, folded like titles, so `cafe` finds `Café`); Enter inserts a
chip "↗ Page › Heading", Escape deletes the `#part` and brings the page list back. A
page whose own title contains the typed text (`C# notes`) keeps the page list, and
`findLinkTargetPage` picks the page for `[[Get#` (an exact title or alias first, else
the first match). The page's headings come from `usePageHeadings`: the open page is read
from the editor store when the menu opens (it holds edits that are not saved yet, and
reading it without subscribing keeps every block editor from re-rendering), any other
page through `listBlocks`.

- The chip has two optional attrs, `blockId` and `heading` (a snapshot of the text, like
  `title`). They are stored as `data-target-block` and `data-heading`. The name is not
  `data-block-id` on purpose: `findBlockElement` looks up `[data-block-id]`, and a chip
  above its own heading would be found first.
- Clicking a chip goes to `pageLinkPath(pageId, blockId)`, i.e. `?block=<id>`. `Editor`
  mounts `useScrollToBlock`: once the page's blocks are loaded it scrolls to the block
  and sets `data-flash` for 1.5 s (CSS `block-flash`; nothing at all under
  `prefers-reduced-motion`, only the scroll). It acts once per navigation
  (`location.key`), so opening the same link again scrolls again, and it marks a
  navigation as handled only inside the animation frame, so StrictMode's double effect
  cannot swallow it. A block that is not on the page leaves the scroll alone and shows the
  `wikilink.targetMissing` toast.
- `lib/blocks.ts` matches chips with `TAG_ATTRIBUTES`, which skips quoted values: a
  heading called `a > b` used to be able to end the tag early and make
  `updateWikilinkTitlesInHtml` cut the markup. `updateWikilinkTitlesInHtml` keeps the
  heading when a page is renamed, and now escapes the new title.
- Markdown: export writes `[[Title#Heading]]`; import treats it as a link to `Title`
  (a page whose own title contains `#` wins). The heading cannot be turned into a block
  id there, because the target page's blocks do not exist yet.

**Block links (`[[Page^text]]`, "Copy link to block").** A link to any block, not only a
heading. It reuses everything above: the same chip, `?block=<id>`, scroll and flash.

- **Two ways in.** Typing `^` after the page name turns the menu into that page's blocks
  (`suggestBlocks`: reading order, the whole text is searched, the row shows the first 60
  characters, at most 8 rows, blocks with no text are left out). The block menu's **Copy
  link to block** puts the chip on the clipboard as HTML and `[[Title^blockId]]` as text
  (`copyRichText`, which falls back to the text alone), so pasting into the editor
  inserts a chip and pasting into a text field gives the wikilink. `splitWikilinkQuery`
  now splits at the first `#` or `^`; a page whose title contains either keeps the page
  list. `usePageBlocks` and `usePageHeadings` share one loader, `usePageBlockMap`.
- **One more attr.** `blockLink` (`data-block-link`) marks a link to a block that is not a
  heading. `heading` stays the label snapshot for both (a heading's text or the first
  words of the block, from `blockLinkLabel`; a block with no text is named by its type).
  The flag is what lets Markdown export write `[[Title^blockId]]` instead of `#`.
- **A gone block shows on the chip.** `useMissingBlockTargets` (mounted by `Editor`)
  lists the blocks that chips on the page point at and checks them: the open page against
  the editor store (re-checked 400 ms after the last change, so deleting a block or undoing
  it is noticed), other pages through `listBlocks` once per visit. The ids travel in
  `MissingBlockLinksContext`. A live chip gets the `page-link-chip--missing` class and a
  hint through the `MissingLinkTarget` plugin (a decoration, nothing is written into the
  document); a block drawn without an editor gets the same through `markMissingLinkTargets`.
  The chip still opens the page, so it has degraded to a page link, and undoing the delete
  restores it. This covers heading links too.
- Markdown: export writes `[[Title^blockId]]`. Import (`api/markdownImport.ts`) turns it
  back into a chip when the block exists on that page (`resolveBlock`), otherwise into a
  link to the page. Pasting Markdown into a block has no block lookup, so a pasted
  `[[Title^id]]` becomes a link to the page. `extractWikilinkTitles` counts it as `Title`.

**Page embeds (`![[Page]]`, `![[Page#Heading]]`, the "Embed page" slash command).** Shows
another page, or one heading section of it, read-only inside the page being edited. Block
type `pageEmbed`, content `{ pageId, headingBlockId? }`.

- **Two ways in.** Typing `![[` reuses the `[[` menu (`BlockTextEditor`, trigger
  `/(!?)\[\[([^[\]]*)$/`): pick a page, then optionally `#` and a heading; the block step
  (`^`) is off in embed mode. On an empty block the block turns into the embed
  (`changeBlockType`), otherwise an embed is created after it. The slash command makes an
  empty embed that shows `PageEmbedPicker` (page, then "Whole page" or a heading).
- **Pure logic in `lib/embeds.ts`.** `readPageEmbedContent` (a damaged `headingBlockId`
  gives `null`, it is never widened to the whole page), `getEmbeddedBlocks` (reading order;
  a heading section runs to the next heading of the same or a higher level; `null` when the
  heading is gone), `getEmbeddedNesting`, `getEmbedBlocker` and `getLinkedPageIds`.
- **No cycles, bounded depth.** `getEmbedBlocker(ancestors, target)` gets the chain of pages
  on the way down to the embed (the page being edited first). A target already in the chain
  is a cycle ("A page cannot show itself"); with `MAX_EMBED_DEPTH` (2) embeds above it, the
  target is a link instead of content. The chain is built while rendering, nothing is stored.
- **An embed is a link.** `getLinkedPageIds(block)` is the single place that says which
  pages a block links to (chips and embeds); the editor store, `pageVersions` and
  `markdownImport` use it, so backlinks and the graph include embeds without a new table.
- **Read-only, sanitized rendering.** `EmbeddedBlockList` draws text through
  `toStaticBlockHtml` (the same sanitizer as every static block) and `markMissingLinkTargets`,
  math through `renderMath` (KaTeX, DOMPurify). Embedded blocks carry no `data-block-id`, so
  scrolling, the outline and the flash never find a copy. A chip inside an embed opens its
  page from one delegated click handler. Images, files, videos, boards, databases and the
  table of contents say "shown on the original page only".
- **Cost.** `useNearViewport` loads a source only when the embed is near the screen (and
  keeps it afterwards). At most `MAX_EMBEDDED_BLOCKS` (200) blocks are drawn, with a note,
  and the list sits in an `ErrorBoundary` so a damaged source cannot take the page down.
  A long source is clipped with "Show more". The source is read when the embed mounts, not
  subscribed to: reopen the page to see later edits made elsewhere.
- **States.** Skeleton, "This page is not available" (deleted or in the trash, because the
  store holds live pages only), cycle, too deep (a link), heading missing, empty page.
- Markdown: export writes `![[Title]]`, or `![[Title#Heading]]` when the heading's block is among
  the exported blocks (the ZIP of all pages; `createEmbedTargetLabeler`).
  Import turns a line that is only `![[Title]]` into an embed when the page exists (the
  exact title wins over the `#`/`^` split, so `![[C# Notes]]` is not page "C"); a heading part
  imports as the whole page. The split-pane preview shows a placeholder note.

Not built: a chip's accessible name is its text and chips cannot be focused with the
keyboard, a new tab keeps the path and drops `?block=`, a block inside a collapsed toggle
cannot be reached, and the label is a snapshot (a block whose text changed keeps the old
words; the id is what the link follows).

Not built for embeds: images, files, videos, boards, databases and the table of contents are
not drawn inside an embed; an embed cannot be edited in place (use Open); it does not follow
edits made elsewhere until the page is reopened; the clip height and the depth of 2 are
fixed; a section embed written to a single-page Markdown export loses its heading (only
`![[Title]]` is written there); and a heading embed read from Markdown becomes a whole-page
embed. Nothing here was tried with a screen reader or in Firefox and Safari.
