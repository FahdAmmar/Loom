# Changelog

Release notes for Loom, newest first. Each entry lists what changed and the limitations that are still true today. Project-wide limitations live in the [root README](../README.md).

## Fix: `AppShell.test.tsx` failed on Windows

**Fixed**

- `src/layouts/AppShell.test.tsx` failed to load on Windows with `The argument 'filename' must be a file URL object, file URL string, or absolute path string. Received 'file:///@vite-plugin-pwa/virtual:pwa-register/react'`, while the other 2245 tests passed. `vite-plugin-pwa` resolves `virtual:pwa-register/react` (imported by `UpdatePrompt`, which the shell renders) to the non-absolute id `/@vite-plugin-pwa/...`. Vitest turns that into a `file:///@vite-plugin-pwa/...` URL, which Node accepts on Linux and macOS but rejects on Windows (no drive letter).
- Tests now alias that one module to a local stub (`test.alias` in `vite.config.ts`, `src/test/pwaRegisterStub.ts`). Builds and the app are unchanged: the alias applies only to Vitest.
- New tests: `src/test/pwaRegisterStub.test.ts` (the alias wins over the plugin; fails without it on any OS) and `src/components/UpdatePrompt.test.tsx` (no prompt without an update, Reload, Dismiss, offline-ready toast). Tests: 2251 → 2257 (165 → 167 files).

**Verified:** `npm run typecheck`, `npm run lint`, `npm run test` (167 files, 2257 tests) and `npm run build` pass on Node v22.23.4 (Linux). The Windows failure itself could not be run here; the cause was confirmed with Node's `fileURLToPath(url, { windows: true })`, which throws `ERR_INVALID_FILE_URL_PATH` for that URL.

## Performance pass

**Changed**

- **Smaller first load.** `zod` (only the backup import and database views use it) is no longer started with the app: `parseWorkspaceExport` moved from `api/backup.ts` to `api/backupSchema.ts`, and `viewConfig.ts` and `backupSchema.ts` load `zodConfig` themselves. The HTML exporter (`marked`) loads when "Export as HTML" is chosen. The command palette (and `fuse.js`) is its own chunk: it is fetched and mounted closed when the browser is idle (skipped when the person asked to save data), so Ctrl+K is as quick as before. The Arabic dictionary is its own chunk (`src/i18n/index.ts` has `loadLocale`, `isLocaleLoaded`; `useT` re-renders when a language arrives); it loads at start when Arabic is the saved language and before the layout switches in Settings. The editor chunk is fetched when idle, so the first page opens faster.
- **No artificial latency in production.** `networkDelay()` in `src/api/_mockDb.ts` now waits only in development (`import.meta.env.DEV`); a production build answers at once. Tests already mocked it, and the loading states are still exercised while developing.
- **One save per burst of edits.** `schedulePersist` queues one save that reads the newest data when it runs, instead of writing the whole database once per write. A write during a running save queues exactly one more. `src/api/_mockDb.coalesce.test.ts` covers it.
- **Typing re-renders one block, not the page.** `EditorBody` read the whole block map and built new dnd-kit sensor options on every render, so each keystroke re-rendered every block, board and menu on the page. It now reads a block count, and the sensor options (here and in `PageTree`, `TabBar`, `BoardBlockView`) are module constants. `BlockList` builds its index lookup once (it called `findIndex` per block) and keeps the sortable id list the same array while the order is unchanged.
- **Smaller build output.** A Vite plugin (`katexWoff2Only`) removes the `.woff` and `.ttf` fallbacks from KaTeX's CSS (no supported browser asks for them). `dist/` goes from 3328 kB (126 files) to 2530 kB (92 files).
- New: `src/lib/idle.ts` (`runWhenIdle`, `prefersSavedData`) and its test. Tests: 2241 → 2251 (163 → 165 files). No dependency was added or removed.

**Measured** (Chromium, production build served by `vite preview`, service worker off, median of 5 runs; "slow" = CPU ×4 and 1.6 Mbps / 150 ms, original build first)

- First screen JavaScript and CSS: 908 → 693 kB (gzip 276 → 213 kB, Brotli 237 → 185 kB).
- First paint 2030 → 1740 ms, largest paint 2510 → 2060 ms, sidebar shown 2620 → 2250 ms (slow network).
- Opening a second page 446 → 204 ms; a search for "roadmap" 282 → 262 ms; the first Ctrl+K 98 → 140 ms.
- Typing 61 characters on a page with a board: the middle keystroke took 48 → 24 ms and the slowest tenth 72 → 40 ms (CPU ×4).
- React (development build) rendered 396 dropdown menus per 10 keystrokes on that page; now 22.

**Verified:** `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test` (165 files, 2251 tests) and `npm run build` pass on Node v22.23.4 (Linux). `npm run test:e2e`: 89 of 90 in one run; the failing test, `headingLinks.e2e.ts` (the heading-link highlight), passes alone and fails now and then with four browsers at once, on the original build too. No horizontal overflow on 9 routes at 7 widths (320 to 1920 px).

**Known limitations**

- The first Ctrl+K (98 → 140 ms in the slow run) pays for mounting the palette once; with Save-Data on, the palette loads on the first open instead.
- A person whose saved language is Arabic downloads the Arabic dictionary at start (it is the same size as before, now a separate request). If it cannot be fetched (offline, not cached), the app starts in English.
- Numbers come from a headless Chromium on a shared 2-CPU machine with throttling, not from real devices, and vary by about 5 to 10% between runs.
- `.claude/skills/` is 13.7 MB of the 16.4 MB project (hallmark 7.2 MB, taste-skill 2.5 MB); it was left as it is.

## Vercel readiness

**Changed**

- **`package.json` now has `engines.node`** (`^22.22.2 || ^24.15.0 || ^26.0.0`, the versions that `react-router` and `jsdom` allow and that Vercel offers). Vercel ignores `.nvmrc`, so without it the deployment used whatever the dashboard said. No application code changed.
- **`vercel.json`:** `framework`, `installCommand` (`npm ci`), `buildCommand` and `outputDirectory` are set in the file instead of the dashboard, and the single-page rewrite no longer covers `/assets/`, so a missing hashed file is a 404 and not `index.html` served as JavaScript. The Content-Security-Policy and the other headers are unchanged. `securityHeaders.test.ts` has two new tests for the rewrite.
- Verified on Node v22.23.4, v24.22.3 and v26.13.1 (Linux): `npm run typecheck`, `npm run lint`, `npm run build` on all three, and `npm test` on 22 and `npm run test` on 26 (the same script; 163 files, 2243 tests). The real `vercel.json` was turned into routes with Vercel's own `@vercel/routing-utils` and the `dist/` folder was served behind an emulation of those routes in Chromium: 19 of 19 checks (deep links, headers, caching, no Content-Security-Policy violation on 19 routes, service worker, offline reload).

**Known limitations**

- That was an emulation of Vercel's router, not a deployed Vercel site. `npm audit` still reports 7 build-toolchain advisories (see the README, "Security Notes").

## Relation properties

**Changed**

- **A third new property type in "Add a property": Relation.** It links a row to other pages. The cell and the page header show each page as a chip that opens it (with its icon, and a small button to remove it) and a button that opens a dialog: a search field (title or alias, accent- and Arabic-spelling-insensitive, like the `[[` menu), a list of up to 30 matches, arrows to move and Enter to toggle, `aria-multiselectable`. The row's own page is never offered; at 100 pages (`MAX_RELATION_PAGES`) the dialog says so and stops adding.
- **Trash and deletion.** The ids stay in the value while a page is in the trash, so restoring it brings its chip back; until then the chip reads "Page not available" and can be removed. A permanent delete (`permanentlyDeletePage`, `emptyTrash`, and the 30-day purge at startup in `_mockDb.ts`) takes the id out of every relation (`pruneRelationValues`), and a relation left empty is stored as `null`.
- **Edges.** A relation saves one `Link` per page (`Link.sourcePropertyId` instead of `sourceBlockId`) in the same write as the value (`syncPropertyLinks` in `src/api/links.ts`, called by `updatePropertyValue`), so the row appears in the target's backlinks and in the graph, and the two cannot disagree. Clearing the value or deleting the property removes them (`removePropertyLinks`). Block links are untouched.
- **API checks.** `updatePropertyValue` refuses a value that is not a list of strings (400) or has more than 100 pages (400, nothing saved), and silently drops the row's own id, repeats and pages that do not exist (a page in the trash counts as existing). The backup schema accepts `"relation"`, `Link.sourcePropertyId`, and a list of up to 100 for a relation while a multi-select stays at 20 (`superRefine`).
- **Table, board, gallery.** A relation column sorts and groups by the title of its first available page (`withRelationTitles`, through `usePropertiesForSorting`); the filter offers "contains" with a picker of the pages the column points at (the filter stores the page's id, so a rename does not break it), "is empty" and "is not empty"; summaries are none, count and empty. Cards write it as text ("Project: Roadmap, Design"), through `usePageTitleOf`. `TableFilters` has a new `properties` prop.
- New code: `src/lib/relations.ts`, `RelationInput.tsx`, `RelationPickerDialog.tsx`, `src/features/database/relationHooks.ts`; changed `PageProperties.tsx`, `TableFilters.tsx`, `TableView.tsx`, the board and gallery views, `tableUtils.ts`, `boardUtils.ts`, `properties.ts`, `pageProperties.ts`, `pages.ts`, `_mockDb.ts`, `links.ts`, `backupSchema.ts`. 10 keys in English and Arabic. No dependency was added.
- Tests: 2176 → 2241 (160 → 163 files). A new Playwright spec, `e2e/relation.e2e.ts` (2 flows: pick by keyboard, remove, pick again, reload, the page shows the row in its backlinks, axe clean; the picker in Arabic); the full Playwright run is 90 of 90 in Chromium (88 before).
- Verified on Node v22.23.4 (Linux, 2 CPUs), not on the Node 26 used elsewhere: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` / `npm run test`, `npm run build`, `npm run test:e2e` and `npm audit --omit=dev` (0 vulnerabilities) pass.

**Known limitations**

- A relation is one-way: there is no matching column on the target page. Rollup and formula are still to come.
- A restored backup keeps the ids it holds: ids of pages that are not in it show as "Page not available", and an edge file that disagrees with the values is not repaired.
- A filter offers only the pages the column points at today, so a page that no row uses cannot be filtered for; a saved choice whose page is gone shows as "Page not available".
- Sorting and grouping go by the first page only; a row with two pages is in one group. The picker lists 30 matches at a time (type to narrow) and has no "create a page" shortcut.
- Board and gallery cards show the relation as text, not chips; the calendar does not show it.
- Checked in Chromium (production build) in English and Arabic, light and dark, and at phone width in screenshots, with axe; not tried in Firefox or Safari, with a screen reader, or on a real phone.

## Multi-select and URL properties

**Changed**

- **Two new property types in "Add a property".** **Multi-select** shows its chosen choices as chips and opens a menu of checkboxes that stays open, so several choices can be switched in one go (arrow keys and Space work). It has the same **Edit options** and new-choice flow as Select (`MAX_OPTIONS`, `parseOptionList`); a value that is no longer among the options is dropped when read (`normalizeMultiValue`), and an empty selection is stored as `null`. **URL** shows the host as a link that opens in a new tab (`rel="noopener noreferrer"`) with a pencil to edit; the field is a plain input while empty or being edited, and an invalid address is not saved and shows an inline alert.
- **One place decides what a URL is.** `normalizeWebUrl` in `src/lib/url.ts` builds on `normalizeLinkUrl` but allows only `http:` and `https:` (no `mailto:`) and at most 2048 characters. It is applied three times: in the editor, in `updatePropertyValue` (an unsafe value throws a 400 `ApiError`, a multi-select value that is not a list of strings does too), and again when a stored value is drawn, so an address that arrived through a restored backup is shown as text, never as a link. The cell shows only the host (`getUrlHost`, a leading `www.` removed); an international domain stays in its ASCII form, which also makes look-alike domains visible.
- **Every reader of the value handles lists.** `PageProperty.value` is now `string | number | boolean | string[] | null`. `formatPropertyValue` and `isEmptyPropertyValue` in `src/lib/properties.ts` are shared by the table, the board and the gallery. In a table, multi-select and URL filter by "contains", "is empty" and "is not empty" (an array matches if any choice contains the text), summarise as none, count or empty, and sort and group by the first choice (multi-select) or the address (URL); a group of URLs is labelled with the host. Board and gallery cards write both types as text ("Topics: Work, Play", "Website: example.com").
- **Backups.** The zod schema accepts both types and an array value of at most `MAX_OPTIONS` strings; a backup made before this change still imports (new fields are optional).
- New code: `MultiSelectInput.tsx`, `UrlInput.tsx`; changed `PageProperties.tsx`, `TableView.tsx`, `tableUtils.ts`, `boardUtils.ts`, `pageProperties.ts`, `backupSchema.ts`. 7 keys in English and Arabic. No dependency was added; the only stored change is the two type names and the array value.
- Tests: 2098 → 2176 (157 → 160 files). A new Playwright spec, `e2e/propertyTypes.e2e.ts` (2 flows: both types added to a page, `javascript:` refused, kept after a reload, axe clean; the type list in Arabic), and the full Playwright run is 88 of 88 in Chromium (86 before).
- Verified on Node v22.23.4 (Linux, 2 CPUs), not on the Node 26 used elsewhere: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` / `npm run test`, `npm run build`, `npm run test:e2e` and `npm audit --omit=dev` (0 vulnerabilities) pass.

**Known limitations**

- A multi-select with no options of its own uses the preset choices (as Select does), so choices cannot be typed straight into a cell; use **Edit options**. Choices have no colours, cannot be renamed in place (a renamed choice drops out of rows that used the old name) and cannot be reordered by dragging.
- A table sorts and groups a multi-select by its first choice only; a row with two choices appears in one group.
- Board and gallery cards show both types as text, not as chips.
- A URL is not fetched or checked: it is only parsed. A very long address is cut by the cell; its full text is in the link's `title`.
- Checked in Chromium (production build) in English and Arabic, light and dark, and at phone width in screenshots, with axe; not tried in Firefox or Safari, with a screen reader, or on a real phone.

## Windows test run findings and release hygiene

**Changed**

- **`.gitignore`** had two malformed lines (`.zip ` and `zip`) where `*.zip` was meant; release archives are now ignored.
- **A Windows-only `--no-maglev` worker flag was tried and removed.** It was based on public reports that tie `Worker exited unexpectedly` (exit code `0xC0000409`) to V8's Maglev compiler. On Windows 11 (10.0.26300) with Node 26.12.1 it made `npx vitest run --pool=threads` fail with `ERR_WORKER_INVALID_EXEC_ARGV` (worker threads accept only some flags), and nothing showed that it helped. `vite.config.ts` is as in the entry below.
- Verified on Node v26.12.1 (Linux, 2 CPUs): `npm test` and `npm run test` (157 files, 2098 tests, no test slower than 1 s), `npm run lint`, `npm run typecheck`, `npm run format:check` and `npm run build` pass. `package-lock.json` lists the Windows binaries of rolldown, oxlint, lightningcss and Tailwind's oxide, and no test reads the file system, so a missing binary or a path difference is not the cause.

**Known limitations**

- **The Windows failure is not fixed and was not reproduced here** (no Windows machine). Reported on Windows 11 build 26300 with Node 26.12.1: `npm test` ends with `no tests` and one error per test file within seconds, while `npx vitest run src/lib/url.test.ts --environment node` passes. The workers therefore start, and the failure is tied to the jsdom environment; the cause is not known. See [Troubleshooting](../README.md#-troubleshooting).

## Node 26 test run and smaller editor chunk

**Changed**

- **No more `localStorage` warning in the tests.** On Node 25 and later, every Vitest worker printed `ExperimentalWarning: localStorage is not available because --localstorage-file was not provided` (157 times in one run), because Node's own experimental `localStorage` global shadows jsdom's. `vite.config.ts` now passes `--no-experimental-webstorage` to the workers, only when `process.allowedNodeEnvironmentFlags` lists `--experimental-webstorage` (it is absent on Node 20, where an unknown flag would stop the worker). jsdom's real `localStorage` is used; the in-memory shim in `src/test/setup.ts` stays as a safety net for a runner that skips the config.
- **The editor engine is its own chunk.** Tiptap, ProseMirror and their small helpers (`orderedmap`, `rope-sequence`, `w3c-keyname`, `linkifyjs`) form a `tiptap-*.js` vendor chunk, so the build no longer prints Vite's 500 kB warning: editor chunk 598.98 → 172.67 kB plus `tiptap` 426.17 kB. The entry chunk (318.22 → 318.26 kB) does not import it, and `index.html` loads the same files as before; the offline precache is 1952.73 → 1952.63 KiB (58 entries instead of 57).
- Verified on Node v26.12.1 (Linux): `npm test` and `npm run test` (157 files, 2098 tests), `npm run lint`, `npm run typecheck`, `npm run format:check` and `npm run build` all pass. The Windows worker crash described in the README was not reproduced and is not claimed to be fixed.

## Page embeds

**Changed**

- **Show another page inside a page with `![[Page]]`.** Typing `![[` opens the `[[` menu; after the page name, `#` offers that page's headings, and the embed then shows only that heading and what follows it up to the next heading of the same or a higher level. On an empty block the block itself becomes the embed, otherwise it is added below. The slash menu has **Embed page**, which shows a small picker (a page, then "Whole page" or one heading). The embed has a header with the page's icon, title and heading, an **Open** button (⌘/Ctrl-click opens a new tab) and a body that is clipped at about 24 rem with **Show more** / **Show less**.
- **Read-only, through the existing sanitizer.** Text goes through `toStaticBlockHtml` and `markMissingLinkTargets`, so chips inside an embed behave as on the original page: they open their page, and a deleted target looks spent. Math is drawn with KaTeX, a code block as plain code, toggle children open and indented. Embedded blocks carry no `data-block-id`, so scrolling to a block, the outline and the flash never land on a copy. Images, files, videos, boards, databases and the table of contents say "shown on the original page only" instead of being drawn.
- **No loops.** A page cannot embed itself, and A → B → A is stopped at the point where it would close ("Cannot embed a page inside itself"). Embeds inside an embed are drawn down to two levels; deeper ones become a link to the page. The check follows the chain of pages being drawn (`getEmbedBlocker`), so nothing is stored for it.
- **An embed is a link.** `getLinkedPageIds` is now the one place that says which pages a block links to (chips and embeds); the editor store, version history and Markdown import use it, so an embed appears in the source page's backlinks and in the graph without a new table. A deleted or trashed source shows "This page is not available"; a missing heading shows the same note as a broken heading link.
- **Cost is bounded.** A source is read only when its embed is near the screen. At most 200 blocks of it are drawn, with a note, and each embed sits in its own error boundary, so a damaged source page cannot take the page that embeds it down.
- **Markdown.** Export writes `![[Title]]`, or `![[Title#Heading]]` when the heading's block is among the exported blocks (the ZIP of all pages); the single-page preview shows the note "Embedded page — open in Loom to see it". Importing a file turns a line that is only `![[Title]]` into an embed when that page exists; the exact title wins over the `#`/`^` split, so `![[C# Notes]]` is not page "C". A heading part is dropped and the whole page is embedded. The backup schema accepts the new block type `pageEmbed`.
- **Security review.** The `security-auditor` agent reviewed the change (it renders another page's content): no critical findings. One warning and three suggestions were fixed: `![[C# Notes]]` matched page "C"; the 200-block cut now happens before the blocks are scanned; each embed has an error boundary; a damaged heading id shows "not available" instead of widening to the whole page. Pre-existing points it raised, not changed here: the sanitizer allows `class` on any `span` or `p`, so a restored backup could carry utility classes that overlay the interface (a hook that keeps only the chip classes would close it, but it changes the shared sanitizer); two patterns in `lib/blocks.ts` may be slow on a long run of unclosed `<span` tags (not timed); `api/backup.ts` assigns objects by stored id, so an id such as `__proto__` in a hand-made backup might change an object's prototype (not verified).
- New code: `lib/embeds.ts`, `EmbeddedBlockList`, `PageEmbedBlockView`, `PageEmbedPicker`, `useNearViewport`, `textBlockStyles.ts` (the text variants that `TextBlockView` now imports from there), `createEmbedTargetLabeler` and `pageEmbedDraft`. 19 keys (`pageEmbed.*`, `blockType.pageEmbed`) in English and Arabic. No dependency was added; the only new stored shape is the block type.
- Tests: 2004 → 2098 (154 → 157 files), all passing; typecheck, lint and build are clean. A new Playwright spec, `e2e/pageEmbeds.e2e.ts` (8 flows: `![[Page]]` clipped, opened and kept after a reload; a heading section; text around the trigger; the slash menu's picker; a page embedding itself; the Open button from the keyboard, the source's edits seen after coming back, with axe; a trashed source and its restore; the slash command, picker and card in Arabic), and the full Playwright run is 86 of 86 in Chromium (78 before). Build output: entry chunk 316.66 → 318.23 kB, editor chunk 585.50 → 598.98 kB (the build still prints Vite's 500 kB warning for it); the offline precache 1935.45 → 1952.73 KiB.

**Known limitations**

- An embed is not live: the source is read when the embed appears, so edits made on the source page show after the page is reopened, not while both are open. It cannot be edited in place; use **Open**.
- Images, files, videos, boards, databases and the table of contents inside an embed are not drawn. A long source is cut at 200 blocks and clipped in height; the depth of two levels and the height are fixed.
- A section embed in a single-page Markdown export is written for the whole page (`![[Title]]`) because the source page's blocks are not part of that export; the content of an embed is never copied into a Markdown file. A heading embed read from Markdown becomes a whole-page embed. The read-only split pane shows a placeholder note for an embed.
- The embed's header is not a heading and the only focusable control is **Open**; the body is not keyboard-focusable. Checked in Chromium (production build) in English and Arabic with axe; not tried in Firefox or Safari, with a screen reader, or at phone width by hand.

## Block links

**Changed**

- **Link to any block with `[[Page^`.** After the page name, typing `^` turns the `[[` menu into that page's blocks in reading order (a toggle's children follow the toggle), filtered by what follows. The whole text of a block is searched, each row shows its first 60 characters, at most 8 rows are listed, and blocks with no text are left out. Enter inserts a chip "↗ Page › first words"; Escape deletes the `^part` and brings the page list back. `[[Page#` and `[[Page^` share one rule: a page whose own title contains the character keeps the page list.
- **Copy link to block.** The block's menu (the three dots) has a new item. It copies the chip as HTML and `[[Title^blockId]]` as text, so pasting into another page inserts the chip and pasting into a text field gives the wikilink. A block with no text is named by its type ("Divider", "Image"). If the browser refuses the clipboard, a short message says so. Clicking the chip opens the page scrolled to the block with the same 1.5 s flash as a heading link.
- **A deleted block shows on the chip.** The chip turns muted with a dashed underline and the hint "Block not found" (or "Heading not found"), and still opens the page, with a short note. This also closes the limitation of the previous entry for heading links. The check runs once per page when it opens (other pages are read through the API) and again 400 ms after the open page's blocks change, so deleting a block, and undoing the delete, is noticed. Nothing is written into the text: undoing the delete brings the link back to normal.
- **One new optional chip attribute**, `data-block-link`, marks a link to a block that is not a heading; `data-heading` holds the first words of the block. Chips and backups saved before this change read and behave exactly as before.
- **Markdown.** Export writes `[[Title^blockId]]`. Importing a file restores the chip when that block exists on that page and has text, otherwise it becomes a link to the page. `extractWikilinkTitles` counts `[[Notes^block-1]]` as `Notes`. The id has no spaces, so the last `^` is the separator and a title such as `C^2` stays whole.
- **A small bug fixed on the way.** The three block buttons are wider than the gutter, and the last one sat under the text; the row now raises them (`z-10`) so the last one stays clickable where it overlaps the text.
- New code: `lib/blockLink.ts`, `blockLinkLabel` and `getReadingOrderBlocks` in `lib/blocks.ts`, `copyRichText`, `splitBlockLinkTarget`, `suggestBlocks`, `usePageBlockMap` (the loader that `usePageHeadings` and the new `usePageBlocks` share), `useMissingBlockTargets`, the `MissingLinkTarget` plugin and the block step of `WikilinkMenu`. `findHeadingLinkPage` is now `findLinkTargetPage`. 9 new keys (`block.*`, `wikilink.*`) in English and Arabic; `wikilink.headingMissing` became the chip hint and the page note is `wikilink.targetMissing`. No dependency was added; nothing new is stored.
- Tests: 1911 → 2004 (148 → 154 files), all passing; typecheck, lint, build and `format:check` are clean. Three new Playwright flows (typing `[[Long page^number 33` and landing on the block after a reload; Copy link to block, paste on another page, click, delete the target and see the chip degrade, in a real Chromium clipboard; the menu in Arabic with axe), and the full Playwright run is 78 of 78. Build output: entry chunk 316.66 → 316.66 kB, editor chunk 581.22 → 585.50 kB, precache 1927.49 → 1935.45 KiB.

**Known limitations**

- A chip's accessible name is its text, and chips are not keyboard-focusable (as before for page links).
- ⌘/Ctrl-click opens the page in a new tab without the block, because tabs keep only the path. A block inside a collapsed toggle is not drawn, so its link opens the page with the same note.
- The words on a chip are a snapshot: a block whose text changed keeps the old words (the id is what the link follows).
- Another page's blocks are read once per visit, so a block deleted there after the page was opened is noticed on the next visit. Pasting Markdown into a block (not importing a file) turns `[[Title^id]]` into a link to the page, because that path has no block lookup. Pasting only the plain-text copy of a block link gives the text, not a chip.
- Checked in Chromium (production build) in English and Arabic with axe; not tried in Firefox or Safari, with a screen reader, or at phone width by hand. The HTML clipboard write is a Chromium-tested path; elsewhere it falls back to the plain text.

## Heading links

**Changed**

- **Link to a heading with `[[Page#`.** After the page name, typing `#` turns the `[[` menu into that page's headings, indented by level and filtered by what follows (case, Latin accents and Arabic diacritics are ignored). Enter inserts a chip "↗ Page › Heading"; Escape deletes the `#part` and brings the page list back; a page without headings says so, and so does a heading filter with no match. A page whose own title contains `#` ("C# notes") keeps the page list, and `[[Get#` already finds "Getting started".
- **The chip opens the heading.** Clicking it (live editor or plain text) goes to `?block=<id>`; once the page's blocks are loaded the heading scrolls into view and flashes for 1.5 s. Under reduced motion there is only the scroll. Opening the same link again scrolls again. If the heading no longer exists the page opens where it was, with a short note, and nothing throws.
- **Stored as two optional chip attributes**, `data-target-block` and `data-heading`. Chips and backups saved before this change read and behave exactly as before. The name is not `data-block-id`, because the scroll looks up `[data-block-id]` and would find a chip above its own heading first.
- **Two latent bugs fixed on the way.** The patterns in `lib/blocks.ts` that list a page's links and rewrite chip titles stopped at the first `>`, even inside a quoted attribute, so a title or heading such as `a > b` could cut the markup; they now skip quoted values. Renaming a page now keeps the heading part of its chips and escapes the new title (a title with `<` used to be written into the stored HTML as it was).
- **Markdown.** Export writes `[[Title#Heading]]`. Import and paste read it as a link to the page; the heading part is dropped because the target page's blocks do not exist yet when the text is converted. `extractWikilinkTitles` counts `[[Notes#Intro]]` as `Notes`, so a missing page is created once, under its own name.
- New code: `lib/pageLink.ts`, `usePageHeadings`, `useScrollToBlock`, `scrollToBlock` / `flashBlock`, `suggestHeadings`, `findHeadingLinkPage` and the heading step of `WikilinkMenu`. The menu's notices and header now sit outside the `listbox`, so it is never an empty list. 6 keys (`wikilink.*`) in English and Arabic. No dependency was added; nothing new is stored.
- Tests: 1851 → 1911 (144 → 148 files), all passing; typecheck, lint, build and `format:check` are clean. Three new Playwright flows (typing `[[Long page#Section 3`, choosing it, reloading, clicking the chip and landing on the heading with the flash; the missing-heading note; Escape; the menu in Arabic with axe), and the full Playwright run is 75 of 75. Build output: entry chunk 316.67 → 316.66 kB, editor chunk 577.41 → 581.22 kB, precache 1921.02 → 1927.49 KiB (the previous entry's figures).

**Known limitations**

- The chip does not show that its heading is gone; only a click does. It keeps "Page › Heading" until the chip is replaced, and the heading text is a snapshot (a renamed heading is not followed). The block id is what the link follows.
- A chip's accessible name is its text, and chips are not keyboard-focusable (as before for page links).
- ⌘/Ctrl-click opens the page in a new tab without the heading, because tabs keep only the path. A heading inside a collapsed toggle is not drawn, so its link opens the page with the same note.
- `[[#Heading]]` (a heading of the same page without a page name) is not supported; `[[Page#Heading]]` typed in the page itself is.
- Checked in Chromium (production build) in English and Arabic with axe; not tried in Firefox or Safari, with a screen reader, or at phone width by hand.

## Page aliases

**Changed**

- **A page can have other names.** A row of chips under the tags (**Aliases**, with "+ Alias") adds names such as "JS" for "JavaScript": Enter adds, Backspace on an empty input removes the last one, Escape closes. An alias is trimmed, 1 to 80 characters, at most 10 per page, and cannot repeat the page's own title or another alias of the same page (case and accents are ignored, so "Café" and "cafe" count as the same). A broken rule shows a message under the row and nothing is saved. Two different pages may share an alias; both are then offered.
- **Where an alias works.** Search finds the page by it and the palette shows "Alias: JS" under the title; the `[[` and `@` menu matches a title or an alias and shows the alias it matched in muted text; and the "unlinked mentions" panel also looks for a page's aliases (3 characters or more) and turns a mention into a link to that page. A duplicated page keeps its aliases, a page in the trash keeps them until it is deleted for good, and a backup export and import keeps them (older backups without the field still import).
- **Nothing new to migrate.** The field is the optional `Page.aliases`; an empty list removes it. New code: `lib/aliases.ts` (`normalizeAliases`, `matchesTitleOrAlias`, `aliasMatchedBy`), `setPageAliases` in `api/pages.ts` and in `usePageStore` (it updates the screen first and puts the old list back if saving fails), and `PageAliases`. 9 keys (`alias.*`, `palette.aliasOf`) in English and Arabic. No dependency was added.
- **A regression caught by the end-to-end run.** The new "All tasks" link on Home made `getByRole("link", { name: "Tasks" })` match two links in six flows of `smoke.e2e.ts`; they now ask for the exact name `"Tasks"`, as the title flows already did. No assertion was removed.
- Tests: 1801 → 1851 (141 → 144 files). Backup tests were added for aliases (kept, optional, limited to 10). The full Playwright run is 72 flows: 70 passed, the 2 that failed were the ones above, and `smoke.e2e.ts` passes in full after the change (26 of 26); the other files were not re-run after that change. Build output: entry chunk 312.82 → 316.67 kB, editor chunk 577.28 → 577.41 kB, precache 1916.17 → 1921.02 KiB.

**Known limitations**

- Aliases are not written to Markdown files as front matter, and are not read back from them; they are not shown as graph labels or in the tab title.
- Renaming a page to the same text as one of its aliases is allowed, and the alias is then redundant until it is removed; it is not cleaned up automatically.
- Checked in Chromium in light, dark, Arabic and at 390 px wide (axe clean, no sideways scroll, alias kept after a reload and found from the palette). The `[[` menu and the unlinked-mention link were checked by unit and component tests, not by hand in a browser. Not tried in Firefox or Safari or with a screen reader.

## Home screen, a security policy and an audit pass

**Changed**

- **A Home screen** replaces the old "Pick a page" message at `/w/default`. One `h1` with the long date, a **Today** button (opens today's daily note and creates it when missing), **Needs attention** (up to 5 open tasks that are overdue or due today, most urgent first, hidden when there are none, with its own loading and error line), **Recent** and **Favorites** (up to 6 pages each, trashed pages skipped, "Edited 3 hours ago" in the interface language) and **New page** and **Open graph** buttons. A workspace with no pages still shows the first-run screen. Nothing new is stored: the lists come from `pagesById`, `recentPageIds` and the tasks API on each render. New code: `WorkspaceHome`, `HomeSection`, `HomePageCard`, `HomeTasks`, and `pickAttentionTasks` and `formatRelativeTime` in `lib/home.ts`. 12 keys (`home.*`) in English and Arabic. The tab label, the browser title and the breadcrumb root now say "Home" instead of "Workspace"; the key `workspace.pickTitle` was removed with the screen it belonged to.
- **A Content-Security-Policy** on both supported hosts (`public/_headers` and `vercel.json`, the same string, checked by `securityHeaders.test.ts`): scripts from the app's own origin only (no inline script, no eval), `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, only the YouTube privacy host may be framed, and `connect-src 'self'`. To make that possible the theme script that ran inline in `index.html` moved to `public/theme-init.js` (still before first paint; served with `no-cache`), and `src/zodConfig.ts` turns on Zod's `jitless` mode, because Zod's code generation probes `new Function`, which the policy reports. Checked in Chromium with the header applied: no violation on the pages that were opened.
- **A dead dependency removed.** `api/client.ts` held an Axios instance that nothing used; it now holds only `ApiError` (the app makes no network calls). Axios is out of `package.json` and the lockfile, and the shared `client-*.js` chunk went from 139.66 to 81.65 kB.
- **The quality gates work again.** Lint, Prettier and Vitest were scanning the vendored skill packs under `.claude/skills/` and failing on code that is not ours; they are now excluded in `.oxlintrc.json`, `.prettierignore` and `vite.config.ts`.
- **Accessibility fixes from a browser audit** (axe WCAG 2.2 on every route, light and dark, then by eye at 1360 and 390 px, and in Arabic):
  - Colour: gold, violet and mint text on tinted chips fell under 4.5:1; new `*-ink` tokens in `index.css` (worst case 4.9:1) are used by `tagColors.ts`, and the board and the template preview now share those colours instead of keeping their own copy.
  - Every screen has one `h1` (`EmptyState` takes `as="h1"`; the graph has a screen-reader heading).
  - The sidebar's Graph, Tasks, Tags, Templates and Trash links are pinned under the scrolling page list, so a short window no longer hides them.
  - The page title row wraps on a phone instead of squeezing the title to an ellipsis.
  - `dir="auto"` on page titles in the tree, favorites, recents, daily notes and tabs, and on each list item of a page (`lib/textDirection.ts`), so an English title in an Arabic page (and the reverse) truncates and bullets on the correct side.
  - Larger hit areas for the tag remove button and the table column resize handle.
- Tests: 1767 → 1801 (135 → 141 files); one Playwright flow added (71 → 72): Home opens today's note and lists it under Recent, with axe. Two existing flows were updated for the new name and key (the tab title test and the Arabic screens test). Build output: entry chunk 305.56 → 312.82 kB, editor chunk 577.13 → 577.28 kB, precache 1951.97 → 1916.17 KiB.

**Known limitations**

- Home has no "this week" strip, cannot hide or reorder its sections, and a task is completed on its page, not from the card. The demo content has no task due today, so **Needs attention** was checked by unit and component tests, not by eye in a browser. Not tried in Firefox or Safari or with a screen reader.
- The policy keeps `style-src 'unsafe-inline'` (the editor and React set inline styles) and `img-src https:` (images can be remote). It was tested in Chromium by applying the header to a preview server, not on a deployed Netlify or Vercel site.
- A script check on a 390 px screen still finds controls under 24 × 24 px: the task checkbox (14 px) and a few small buttons in the property row ("Edit options", "Remove property"). The heading levels of the "Meeting notes" template are written by the template, so the page's heading order is not clean. The graph shows node labels only on hover or zoom.
- `npm audit` now reports 7 advisories (3 low, 4 moderate), all in the build toolchain (`vite-plugin-pwa` through `workbox-build`: `deepmerge`, `glob`, `minimatch`, `serialize-javascript`); none is shipped to users, and `npm audit --omit=dev` reports 0. The suggested forced fix changes the `vite-plugin-pwa` version, so it was left for a decision.
- In one full end-to-end run with four workers, the calendar flow hit a browser crash ("session closed") and passed on its retry; run alone it passes.

## Table of contents block, a better code block and table summaries

**Changed**

- **A table-of-contents block** (`/toc`). It lists the page's headings (levels 1 to 3, including those inside open toggles) where you place it, scrolls to a heading when you click it (instantly when the system asks for reduced motion), marks the heading you are reading, and follows every edit. Nothing is stored in the block (`content: {}`): the list is derived from the page's headings on each render, with the same `getOutline` the "On this page" panel uses. A page with no headings shows a short hint. The list markup is now one shared component, `OutlineList`, used by both. The block is a `nav` named "Table of contents" and is printed with the page.
- **Exports.** The Markdown file leaves the block out (re-imported, it would only be plain bullets). The standalone HTML file writes it as a nested list of the headings, because a reader of that file has no live block to click (`pageToMarkdown(…, { tocAsList: true })`, used only by the HTML export). The backup schema accepts the new type.
- **Code block: copy, line numbers, wrap and 14 more languages.** A header with three buttons: **Line numbers**, **Wrap long lines** and **Copy code** (a toast says whether it worked; the button is off while the block is empty, and a browser with no clipboard API gets the "couldn't copy" message). Line numbers sit in a gutter that shares the code's font, size and line height, so they cannot drift. While they are shown, long lines do not wrap and the code scrolls sideways (wrapped lines would break "one number per line"), so **Wrap** is off and says why. The language picker shows readable names ("C#", "HTML / XML", "Dockerfile") in alphabetical order, and the list grew from 9 to 23: Java, C#, C / C++, Go, Rust, PHP, YAML, Diff, Dockerfile, Kotlin, Swift, Ruby, PowerShell and INI / TOML, each its own lazy chunk. More fence names resolve (`cs`, `c#`, `c`, `c++`, `golang`, `rs`, `yml`, `ps1`, `docker`, `kt`, `rb`, `toml`). The block now stores `{ code, language, showLineNumbers?, wrap? }`; blocks saved before read back unchanged (wrap is on unless it is `false`).
- **Table views can show a summary under each column.** A footer row shows how many rows are on screen and, under each column, a picker: **Count values**, **Count empty**, and for numbers **Sum**, **Average**, **Minimum** and **Maximum**, and for checkboxes **Percent checked**. The summary follows the view's filters and sort, is saved with the view (`aggregates`, by column name), is kept apart per view, and is copied when a view is duplicated. A stored choice that does not fit the column's type is ignored, not lost. Numbers are written with Latin digits in both languages, like the rest of the app. The count in each group header already existed; only the footer is new. The footer is hidden while a filter leaves no rows.
- **A bug fixed on the way: the code block's height.** The textarea was resized by hand on each keystroke, so its height could go stale when an option changed (a gap under the last line). A hidden copy of the text now sets the block's height, and the textarea fills it; this also gives a multi-line plain-text block its full height when the page opens.
- New code: `TocBlockView`, `OutlineList`, `lib/clipboard.ts`, `CODE_LANGUAGE_OPTIONS` in `lib/highlightCode.ts`, `TableAggregates`, and `aggregate`, `aggregatesForType`, `effectiveAggregate`, `columnValues` and `formatAggregate` in `tableUtils.ts`. `BlockRow` now merges a code block's content with what it already holds, instead of replacing it. 18 keys in English and Arabic (`blockType.toc`, `toc.*`, `code.*`, `aggregate.*`). No dependency was added.
- Tests: 1664 → 1767 (131 → 135 files). Six Playwright flows were added (65 → 71): the contents block listing, jumping, following a rename and surviving a reload, and in Arabic with axe; a code block keeping its language and line numbers after a reload, copying its code to the real clipboard and passing axe; long code scrolling sideways instead of wrapping; and table summaries following a filter and surviving a reload, and in Arabic with axe. Two existing flows were narrowed because of the new elements: typing `/جدول` now lists "جدول المحتويات" as well as the table, so that flow picks the table by its whole name, and the grouping flow looks for group counts in the table body only, since the footer also says "3 rows". Build output: entry chunk 304.78 → 305.56 kB, editor chunk 570.54 → 577.13 kB, precache 1898.40 → 1951.97 KiB (the 14 language chunks account for most of the precache growth).

**Known limitations**

- The contents block has no depth setting (always levels 1 to 3), cannot be limited to part of the page, and is left out of Markdown files. In the read-only split pane it is not shown.
- Line numbers count lines of the stored text (a line break is a new number), and wrapped code has no numbers at all. Wrap is a block choice, not an app setting. Not every highlight.js language is offered, and the 14 new chunks add about 50 KiB to the offline precache.
- Table summaries are over all rows on screen, not per group; there is no summary for dates (earliest, latest) or for the Name column, and formulas and rollups are not built (they need a safe expression parser).
- Not tried in Firefox or Safari, on a real touch device, with a screen reader, or with a code block of thousands of lines (the gutter is one text node and was not measured). The code block and the footer were looked at in Chromium in light, dark and at 390 px wide; the Arabic footer was checked by an end-to-end flow and axe, not by eye.

## Gallery view, word count and page titles

**Changed**

- **A database block can show its sub-pages as a gallery.** "Add view" now offers Table, Board, Calendar or Gallery. Every row is a card in a responsive grid (cards are at least 14 rem wide, so a phone gets one column): a link to the page with its cover (when it has one), icon, title and up to three chosen properties written out the way the board writes them ("Status: In progress"). The view keeps its own filters and sort, saved with the view (with no sort the cards follow page order); a **Card properties** menu chooses the properties (it is the board's menu, now shared: with a gallery it stops at three and says so); the last tile adds a page, one at a time, and a failure shows a message. Cards are real links, so a click, a middle click and Tab work as they do for any page link. When printing, the controls and the add tile are hidden and the cards stay.
- **Word count and reading time** sit under the page title: "Words: 53 · Reading time: about 1 min". Words are counted with `Intl.Segmenter` (Unicode word boundaries, so Arabic punctuation and mixed Arabic and English text count correctly), with a whitespace fallback where it does not exist; reading time is the count over 200 words a minute, rounded up, never below one. The numbers are derived from the page's blocks on every change and are never stored; counting runs at a lower priority than typing. Code and math blocks are not counted (they are source text, not prose). Nothing shows for an empty page or while the page is loading, and the line is hidden when printing.
- **The browser tab is named after the screen**: "Notes — Loom", "Tasks — Loom", "Graph — Loom", and so on, in the interface language, so history entries and screen readers tell screens apart (WCAG 2.4.2). A page shows its own title (it follows a rename; "Untitled" when it has none), a missing page or tag says so, and leaving a screen puts "Loom" back. Trash had its own `<title>` with a different separator; it now uses the same hook as every other screen.
- **Shared code instead of copies.** `buildCardDetails` (what a card shows besides its title) moved to `boardUtils.ts` and is used by the board and the gallery; the board's "Card properties" menu became `CardPropertiesMenu`. The board looks and behaves as before (its tests are unchanged and pass). New code: `lib/stats.ts`, `lib/documentTitle.ts`, `hooks/useDocumentTitle.ts`, `galleryUtils.ts`, `DatabaseGalleryView`, `GalleryCard` and `PageStats`. New views store `type: "gallery"` and reuse the existing `visibleProperties` field, so no stored data changed. 6 keys (`view.gallery`, `view.cardProperties`, `view.cardPropertiesLimit`, `galleryView.list`, `galleryView.addFailed`, `stats.summary`) in English and Arabic; `boardView.properties` became `view.cardProperties` with the same text. No dependency was added.
- Tests: 1592 → 1664 (125 → 131 files). Seven Playwright flows were added (58 → 65): the tab title on every screen, after a rename and in Arabic; the word count updating while typing and in Arabic; a gallery with card properties kept after a reload, and the Arabic gallery mirrored, with axe. Build output: entry chunk 303.51 → 304.78 kB, editor chunk 566.41 → 570.54 kB, precache 1891.68 → 1898.40 KiB (the bundler now puts the HTTP client, axios, in a shared `client-*.js` chunk of 139.66 kB; it used to be inside `useT-*.js`, which went 211.68 → 72.62 kB, and the two together grew by 0.6 kB).

**Known limitations**

- A gallery card shows a cover only from the page's preset cover (custom covers are task 3.5), and an icon as text; there is no "card size" or "image from a file property" option.
- The properties on a card are plain text chips: a Select or Date value is written out ("Due: 2026-11-04"), not coloured or formatted as a date.
- A card is a link, so it cannot be dragged to reorder; order comes from page order or the view's sort.
- The word count has no selection count and is not counted per block; it uses the interface language to pick word boundaries, not the language of the text.
- The tab title changes with the screen but is not announced in a live region; screen readers that do not read a title change on navigation will not say it.
- Not tried in Firefox or Safari, with a finger on a real touch device, with a screen reader, or with a page of thousands of blocks (the deferral of the count is not measured). The gallery was looked at in Chromium in light, dark, at 390 px wide and in print.

## Tabs and a read-only split view

**Changed**

- **Open pages in tabs.** A tab bar appears under the top bar once a second tab is open. ⌘/Ctrl-click or a middle click on a page link (page tree, Favorites, Recent, backlinks, `[[wikilink]]` chips) opens it in the background; **Open in new tab** in a page's "…" menu opens it and shows it. Tabs hold only routes (a page or a screen such as Graph or Tasks), are remembered on this device, follow a page's title and icon when it is renamed, and close with their page when it is deleted (the neighbouring tab, or the workspace home, is shown instead). The address bar stays the source of truth: showing a tab is a navigation, and a tab you navigate away from shows the new page.
- **Keyboard.** Arrow keys (reversed in the Arabic interface), Home and End move between tabs, Enter or Space show one, Delete closes it, Alt+Shift+arrow moves it and the new place is announced. Alt+1…8 show that tab and Alt+9 the last. A pointer can drag a tab or close it with its mark or a middle click. The command palette has **Next tab**, **Previous tab** and **Close tab**; the shortcuts dialog has a "Tabs" group. ⌘/Ctrl+Tab and ⌘/Ctrl+W stay with the browser.
- **Read-only split view.** **Open in split view** in a page's menu shows a second page beside the one you are editing, with **Open here** (swap) and a close button; the command palette has **Close split view**. The second page is drawn from its Markdown export through a sanitizer (no scripts, handlers or `<style>`; links open in a new tab and only when they are web or mail addresses). It is offered at 1024 px or wider, remembered on this device, and closed when its page is deleted.
- Page links in Favorites and Recent now honour ⌘/Ctrl-click and the middle button like the page tree does (before, the browser opened a new browser tab).
- New code: `lib/tabs.ts`, `lib/splitView.ts`, `useTabsStore`, `useSplitViewStore`, `layouts/TabBar.tsx`, `SplitPane`, `hooks/useTabsSync`, `useTabActions`, `useTabShortcuts` and `tabLinkProps`, and `markdownToSafeHtml` in `features/markdown/exportHtml.ts`; `usePageStore.hasLoaded` says when the page list is known. 25 keys (`tabs.*`, `split.*`, `shortcuts.*`, `palette.*`) in English and Arabic. No dependency was added.
- **Accessibility.** The bar is a `nav` named "Tabs" holding a tab list; tabs are named by their title; the close mark is hidden from assistive technology because a tab list may own only tabs (a button beside or inside a tab fails axe), so Delete and the palette are the accessible ways to close a tab. Axe finds no violations in the unit tests or in Chromium.
- Tests: 1473 → 1592 (117 → 125 files). Ten Playwright flows were added (48 → 58). Build output: entry chunk 290.69 → 303.51 kB, editor chunk 566.52 → 566.41 kB, precache 1872.29 → 1891.68 KiB; the split pane is a 2.71 kB chunk that loads only when a second pane is opened.

**Known limitations**

- The second pane is read-only and shows the page as Markdown renders it: a database block (with its table, board and calendar views) appears as a one-line placeholder, and there is no editing in it. An editable second pane needs one editor store per pane and is not built.
- The pane reads its page once; a change made to that page in another browser tab shows after you reopen the pane.
- Tabs are per browser profile and are not shared between browser tabs or devices; a second browser tab keeps its own list until it reloads. At most 20 tabs are kept (the oldest one that is not on screen goes first).
- There are no pinned tabs, tab groups or "reopen closed tab", and a tab cannot be dragged out of the bar.
- Not tried in Firefox or Safari, with a finger on a real touch device, with a screen reader, or on a real Mac keyboard (Option+digit). Dragging a tab is covered by unit tests of the reorder logic but not driven by an end-to-end test.

## Calendar view for database blocks

**Changed**

- **A database block can show its sub-pages on a month calendar.** "Add view" now offers Table, Board or Calendar. Each page sits on the day of one of its Date properties (the first one, or the one chosen in "Show by"); pages with no date, or with a damaged one, wait in a **No date** tray under the grid, and pages dated in another month are counted under it. A day shows three pages and the rest behind "+N more", which opens a list of the whole day. The view has its own filters, and "Today" returns to the current month.
- **Add a page on a day.** An empty day is one big button; a day with pages has a small "+" in its corner. The page is created and given that date; if only the second step fails, the page stays in the tray and a message says so.
- **Change a date three ways.** Drag a chip by its handle (pointer), pick it up and press the arrow keys (one step is one day on the screen, so it works mirrored in Arabic; Down from the last row reaches the tray), or use the chip's menu: **Change date…** (a dialog with the browser's date field) and **Clear date**. Dropping a chip on the tray clears its date. The page moves at once and goes back, with a message, if saving fails.
- **Keyboard and screen readers.** The month is an ARIA grid with one tab stop: arrows move a day or a week (in Arabic Right is the day before), Home / End go to the week's ends, Page Up / Page Down change month, and the controls inside a day are reached with Tab. Weekday names come from `Intl.DateTimeFormat`; the week starts on Sunday in English and Saturday in Arabic. Pick-up, "over", drop and cancel are announced, and a change made from the menu is written to a hidden live region. Axe finds no violations in English or Arabic.
- **Shared code instead of copies.** The month navigation row is now `CalendarMonthNav`, used by the sidebar's daily-notes calendar and the new view; the weekday, month-title and date-key helpers moved to `lib/calendar.ts` (`weekdayName`, `monthTitle`, `formatDateKey`, `shiftDateKey`, `shiftDateKeyByMonths`, `weekBounds` and others) with tests. The "create the property, then set it" flow the board's move used is now `savePropertyValue.ts`, and the board's move calls it (its tests are unchanged and pass). `withPendingValues` takes the property type.
- New views store `dateKey`; views saved before read back with `dateKey: ""`. `.oxlintrc.json` allows `role="grid"` on a `table`. 34 keys (`view.calendar`, 33 `calendarView.*`) in English and Arabic. No dependency was added.
- **One page is added at a time, and it never flashes in the tray.** The add buttons wait while a page is being created and dated, and the new page is drawn on its day from the start (before, it showed for a moment in the **No date** tray between the two steps).
- **Chips keep room for the title.** The drag handle and the menu button sit over the ends of the chip and appear on hover, on focus and always on touch screens, so a title is not cut short by controls that are not in use.
- Tests: 1353 → 1473 (111 → 117 files). Three Playwright flows were added (45 → 48): give pages dates by menu, keyboard and mouse, clear them, reload and see the same dates in the table; add pages to a day, fold the fourth into "+1 more" and move around by keyboard; the Arabic calendar mirrored, with the week starting on Saturday and axe. Build output: entry chunk 289.83 → 290.69 kB, editor chunk 548.46 → 566.52 kB, precache 1848.24 → 1872.29 KiB.

**Known limitations**

- On a screen narrower than about 36 rem the month scrolls sideways inside its own box, so chips stay readable.
- A date is a plain local calendar date: no time of day, no ranges, no week or day layout.
- A chip can be dragged to another day of the month on screen; to move it to another month, change the month first or use Change date….
- The Date property itself must still be added in a table view first; the calendar cannot create it.
- The "+N more" list and the tray are plain lists: pages in them are moved with their menu, not by dragging from the list.
- Not tried with a finger on a real touch device, in Firefox or Safari, with a screen reader, or with hundreds of pages on one day.

## Sorting, reordering and new choices on the board

**Changed**

- **Cards can be placed by hand inside their column.** Drag a card onto another card of its column with the pointer, pick it up and press Up / Down with the keyboard (Left / Right still change column), or choose **Move up / Move down** in the card's menu. The order is the pages' own order (`Page.order`), so the sidebar and an unsorted table list the rows the same way; no second list is stored. The card moves at once and goes back, with a message, if saving fails, and one reorder is saved at a time. A move from the menu is announced to screen readers ("Alpha is now at position 2 of 4 in Todo."); a drag announces the position too.
- **Sort by a property.** A board has a "Sort by" list (any property, ascending or descending; cards with no value stay last) that is saved with the view. While a sort is on it decides the order: cards do not make room for a drag, Move up / Move down are hidden, and a line under the settings says how to go back ("Page order").
- **New choice from the board.** The last tile opens a small form: type a name, or several separated by commas, and a column appears. The choice is added to the Select property of every row with one call (`addSelectOptionsToPages`), including rows a filter hides. An empty name, a name the board already has and more than 20 choices are refused with a message tied to the field.
- **Bug fixed outside the board:** `movePage` in `api/pages.ts` counted trashed siblings when it placed a page, so with a trashed page between two rows a drop landed one place off. The sidebar's drag and drop was affected too. Two regression tests; the first failed before the fix.
- `usePageStore.movePage` now resolves to `true` when the move was saved and `false` when it was rolled back; the sidebar ignores the value.
- New code: `BoardSortControl`, `NewChoiceTile`, `fieldClass.ts`, `addSelectOptionsToPages`, and in `boardUtils.ts` `findDropColumn`, `reorderPages`, `dropIndexWithinColumn`, `resolveBoardSort` and `planNewChoices`; `boardKeyboard.ts` gained `nextCardPosition` and `createBoardKeyboardCoordinates`; `BoardCard` is sortable. 27 `boardView.*` keys in English and Arabic. No dependency was added.
- Tests: 1258 → 1353 (109 → 111 files). Three Playwright flows were added (42 → 45): place a card inside its column by menu, keyboard and mouse and keep the order after a reload; sorting replaces the by-hand order and is saved with the view; add a choice in Arabic, keep it after a reload and see it in the table, with axe. Build output: entry chunk 289.26 → 289.83 kB, editor chunk 541.72 → 548.46 kB, precache 1838.19 → 1848.24 KiB.

**Known limitations**

- A card dropped in **another** column takes the place page order gives it; choosing its position there would need two saves (value and order) that can half-fail. Use Move up / Move down afterwards.
- Sorting is by property only, not by title, as in the table.
- A choice cannot be renamed, recoloured, reordered or deleted from the board, the Select property itself must still be added in a table view first, and empty columns cannot be hidden.
- Rows create their Select property independently, so their choice lists can differ; a new choice is appended to each list, which can place it before a choice that only some rows have.
- Not tried with a finger on a real touch device, in Firefox or Safari, with a screen reader, or with hundreds of cards in one column.

## Board view for database blocks

**Changed**

- **A database block can show its sub-pages as a board.** "Add view" is now a menu: Table or Board. A board has one column per choice of a Select property (the first Select property, or the one picked in "Group by"), plus a last column for pages with no value. Each card shows the page's icon and title and the extra properties chosen in "Card properties", and opens the page when clicked. A board has its own filters, apart from the other views of the block, and is remembered like any view.
- **Moving a card saves the property.** The card moves at once and goes back, with a message, if saving fails. A page that had no such property gets one first. The table view shows the new value.
- **Three ways to move a card, so dragging is never the only one:** with the pointer by the grip, with the keyboard (Space or Enter on the grip, Left and Right arrows to change column, Space to drop, Escape to cancel; the arrows follow the screen, so they also work in the Arabic interface), and from the "Move to…" menu on every card. Pick-up, the column the card is over, drop and cancel are announced to screen readers.
- **"Add a page" under every column** creates a sub-page and gives it that column's value.
- **Right-to-left:** the column order, grips and menus mirror; a board wider than the screen scrolls inside its own box.
- New code: `boardUtils.ts` (columns and card text), `movePageToColumn.ts` (create-then-set), `boardAnnouncements.ts`, `boardKeyboard.ts`, `DatabaseBoardView`, `BoardColumn`, `BoardCard`, `NoSubpages` (shared with the table), `DropdownMenuCheckboxItem` and `DropdownMenuLabel`. A board view stores `boardGroupKey` and `visibleProperties` in the block; older blocks open unchanged. 18 `boardView.*` keys plus `view.board` in English and Arabic.
- **Found in a real browser and fixed:** with dnd-kit's default smooth scrolling, a quick keyboard drag on a board wider than the screen dropped the card back in its old column.
- **Dependencies updated** after `npm audit` reported 13 vulnerabilities (4 in production): `dompurify` 3.4.17, `zod` 4.6.7, `vite` 8.3.5, `vitest` 4.1.12, `axios` 1.21.0, `fast-uri` 3.1.9 and their transitive packages. `npm audit` now reports 0 in production. `vite.config.ts` uses `import.meta.dirname` (Vite 8.3 warned about `__dirname`).
- Tests: 1172 → 1258 (104 → 109 files). New: `boardKeyboard.test.ts` (7), `DatabaseBoardView.test.tsx` (22), plus `boardUtils`, `boardAnnouncements` and `movePageToColumn` tests, and 4 more in `DatabaseBlockView.test.tsx`. Two Playwright flows were added (40 → 42): move cards by menu, keyboard and mouse and check the table after a reload; add a page to a column in Arabic with axe. Build output (includes the dependency updates): editor chunk 530.97 → 541.72 kB, entry chunk 287.52 → 289.26 kB, precache 1819.08 → 1838.19 KiB.

**Known limitations**

- A board needs a Select property; add that column in a table view first. (A new choice can be created from the board since the entry above.)
- Cards keep page order inside a column: no sorting, no reordering by drag (both came with the entry above). Hiding empty columns is not offered.
- The board is not part of ⌘Z, and a change to it is saved like any view change (after a 600 ms pause); the card's value itself is saved at once.
- Checked by eye in Chromium (light, dark, Arabic, 390 px wide) and with a mouse and the keyboard; not tried with a finger on a real device, in Firefox or Safari, with a screen reader, or with hundreds of cards.
- `npm audit` still lists 5 low findings in the build tooling (`vite-plugin-pwa` → `workbox-build`); the only fix npm offers is a downgrade to `vite-plugin-pwa@0.2.1`, so it was not applied.
- Calendar and gallery views (`4.3`, `4.4`) and column management (`4.5`) are not built.

## Saved views for database blocks

**Changed**

- **A database block keeps its filters, sort and grouping.** They are stored in the block, so they survive a reload and a backup restore; before, all three were lost whenever the page was closed.
- **Several views per block.** Each view has a name and its own filters, sort and grouping. A tab strip above the table switches between them and the view on screen is remembered. The "…" menu next to the tabs renames, duplicates and deletes the active view; deleting asks first and the last view cannot be deleted. A block made before this change opens as one view called "Table", and nothing is written until a setting is changed.
- **Keyboard and screen readers:** the strip is a tablist; the arrow keys (reversed in the Arabic interface), Home and End move between tabs and show the view, and axe finds no violations.
- **Columns that disappear:** a filter, sort or grouping on a column that no longer exists is ignored by the table but kept, and the filter stays visible in the filter row so it can be removed. Damaged stored views are repaired instead of breaking the page.
- New code: `src/features/database/viewConfig.ts` (pure helpers and the zod schema), `ViewTabs`, and a `DatabaseBlockView` that takes the block's content and an `onChange`; `TableView` no longer keeps filters, sort and grouping in its own state. 12 `view.*` keys in English and Arabic. Build output: editor chunk 524.61 → 530.97 kB, service-worker precache 1811.69 → 1819.08 KiB.
- Tests: 1126 → 1172 (102 → 104 files). New: `viewConfig.test.ts` (25) and `DatabaseBlockView.test.tsx` (21: each setting saved to the block, reopening, stale columns, two views kept apart, duplicate, rename, delete, tab order, arrow keys in both directions, axe). One Playwright flow was added (39 → 40): set a filter, add a second view, reload, both are still there.

**Known limitations**

- Only table views existed at this point (the board came with the next entry). Calendar and gallery views (tasks `4.3`, `4.4`) and hiding, reordering and resizing columns (`4.5`) are not built.
- A change to a view is saved like typing (after a 600 ms pause) and is not part of ⌘Z.
- Checked by eye in Chromium in light, dark, Arabic and at 390 px wide; not tried with dozens of views, in Firefox or Safari, or with a screen reader.

## An editor per block only when it is needed

**Changed**

- **A page no longer creates one Tiptap editor for every block.** Text blocks (paragraph, headings, quote, callout, list items, toggle titles) are drawn as plain text and become an editor the first time they are edited: on click (the caret lands where you clicked; a click that ends a text selection does not start editing), on keyboard focus and on Enter or Space. Once created, an editor stays until the page is closed, so its caret and its own undo history are kept. Opening a page of 500 blocks creates no editor at all instead of 520.
- Everything that moves focus by block id still works for a block that has no editor yet: Enter creates the next block and focuses it, ArrowUp / ArrowDown move into a neighbour, "Click to continue writing" and find-in-page focus the block. The caret goes to the end, as before.
- **Find in page keeps its highlights** on blocks that were never edited: a block that holds a match gets an editor, without taking focus, when it is on or near the screen (and at once for the current match). The editor stays after the search is closed.
- Wikilink chips in plain text open their page on click, to the same address as in the editor.
- The plain text is the stored text after `sanitizeRichText`, shaped like the editor's output (`src/lib/staticBlockHtml.ts`) and styled with the same classes (`.block-text-static` mirrors the rules Tiptap injects), so turning a block into an editor does not move anything: 52 blocks of every text type, at 1280 px and 390 px, in LTR and RTL, were measured before and after the swap and none moved by more than 0.5 px.
- New code: `StaticBlockText`, `LazyBlockText`, `useNearViewport`, `blockTextAttributes`, `focusEditorAt` (puts the caret and focuses inside the current event; Tiptap's own `focus` command focuses a frame later, which takes focus back from a second Tab press) and `src/lib/staticBlockHtml.ts`; `BlockTextEditor` gained `initialFocus`, and `TextBlockView`, `ListItemView` and `ToggleBlockView` render `LazyBlockText`. No dictionary keys were added.
- Tests: 1067 → 1122 (98 → 101 files). New: `staticBlockHtml.test.ts` (25, including a comparison with the DOM of a real editor for 16 sample texts), `LazyBlockText.test.tsx` (21), `blockTextAttributes.test.ts` (7), and two axe cases in `a11y.test.tsx`. One Playwright flow was added (33 → 34): a 300-paragraph page opens with no editor, an edit in block 150 survives a reload, and ArrowDown from a mounted block focuses a block that had no editor. The other flows find text through `blockTexts(page)` because a block is no longer `contenteditable` until it is edited. Afterwards `focusEditorAt.test.ts` (4 tests; 1126 tests in 102 files) and `e2e/longPage.e2e.ts` (five flows on a 300-paragraph page, 34 → 39): moving a block 40 rows down with the keyboard, moving one with the mouse, an outline entry scrolling a far heading into view, Tab visiting every row in order, and find in page showing a match far below the fold.

**Fixed**

- **Every non-empty block had no accessible name** (axe `aria-input-field-name`; a text box is never named by its content and the label was only set while the block was empty). Each block that is not a heading now keeps an `aria-label` ("Block content", or its placeholder while empty); a heading is still named by its own text. This is also true of the live editor and replaces the "axe reports the Tiptap field as unnamed" limitation noted under "Task due dates and priority".

**Measured** (this container, headless Chromium, production build, a page of 500 blocks made by Markdown import: 20 headings, 50 list items, 450 paragraphs; median of 3 cold opens; one machine, not a user's device):

|        | editors | page open until all blocks exist | script   | JS heap |
| ------ | ------- | -------------------------------- | -------- | ------- |
| before | 520     | 7,878 ms                         | 6,764 ms | 96 MB   |
| after  | 0       | 2,149 ms                         | 1,066 ms | 55 MB   |

Layout and style at load (about 90 ms and 80 ms) and the cost of scrolling the page (about 13 ms of layout, 14 ms of style) did not change. Build output, before vs now: entry chunk 287.41 → 287.42 kB, editor chunk 521.87 → 524.61 kB, service-worker precache 1808.80 → 1811.69 KiB.

**Tried and not adopted (task `1.3`):** `content-visibility: auto` on each block row. After this change it moved work instead of removing it (layout + style 168 → 109 ms at load, but 27 → 189 ms while scrolling; page open 2,149 → 1,988 ms), and it makes the row the containing block of `position: fixed` elements, which would misplace the slash and wikilink menus (a fixed box at 50 / 50 was drawn at 150 / 350). It was removed; the numbers are in `features.md`.

**Known limitations**

- Plain text has no selection toolbar and cannot be pasted into until a click turns it into an editor, which happens on the same click. Selecting text by dragging does not start editing.
- Every block is still one Tab stop, as before; Tab into a block starts its editor.
- The editor chunk is still about 525 kB and triggers Vite's 500 kB warning (task `1.7`).
- Not verified: the iOS software keyboard (the editor is created and focused inside the tap with `flushSync` for it, but that needs a real device), a screen reader (only axe and roles are checked), Firefox and Safari, Node 24 (run on Node 22.23.4), and the screenshot comparison planned in `1.8`.

## Find and replace in a page

**Changed**

- **`⌘/Ctrl + F` on a page opens a find bar** (find field, replace field, match count, previous / next, Match case, Whole word, Replace, Replace all, close). Every match is highlighted in the page and the active one also has an outline and an underline, so it is not shown by colour alone (the same in dark mode, in print the highlights are dropped, and in forced-colours mode they use system colours). Enter and `⌘/Ctrl + G` go to the next match, `⇧ + Enter` and `⌘/Ctrl + ⇧ + G` to the previous one, both wrapping at the ends. Selecting a short single-line piece of text before pressing `⌘F` starts the search with it. Escape closes the bar from anywhere inside it and puts the cursor back where it was. On screens other than a page, `⌘F` still opens the browser's own find.
- Matching works on the **stored blocks**, not on the editors that happen to be mounted, so it will keep working when editors are mounted lazily (task `1.2`). It covers paragraphs, headings, lists, checklists, toggles, quotes, callouts and code blocks (matches in code are drawn in a layer under the syntax colours). Arabic diacritics and alef variants match, the same way as in search; a wikilink chip counts as one character.
- **Replace** changes the active match and moves to the next one; **Replace all** changes every match and says how many. Each is one undo step (`⌘Z` while focus is not in a text field, or the undo button; the labels are "Replace" and "Replace all"). Replacement text is always written as text, never as markup, and the formatting around the replaced text is kept. Open editors update by themselves (they notice a block that was changed from outside), which also starts that block's own typing undo afresh.
- New code: `src/lib/findInPage.ts` (pure matching, `splitAtRanges` for code), a `caseSensitive` option in `src/lib/normalizeText.ts`, `useFindStore`, the `SearchHighlight` Tiptap extension, `replaceInPage.ts` (replacement on a headless Tiptap document), `findActions.ts`, `useFindInPage.ts` and `FindBar.tsx`. 19 new dictionary keys in each language. `CodeBlockView` now needs a `blockId` prop.
- Tests: 893 → 1067 (92 → 98 files). New files: `findInPage.test.ts` (39), `findTextOffsets.test.ts` (8), `useFindStore.test.ts` (22), `replaceInPage.test.ts` (25), `findActions.test.ts` (17), `FindBar.test.tsx` (22); additions to `useGlobalShortcuts.test.tsx`, `a11y.test.tsx`, `normalizeText.test.ts` and `useEditorStore.test.ts`. One Playwright flow was added (32 → 33): `Ctrl+F`, type, see two highlights and "1 of 2", step, replace all, `Ctrl+Z`, close with Escape.

**Fixed**

- **Text typed just before another edit could briefly disappear from the store.** A save response, the block reload after adding a block and a block move put the API's copy of a block into the store, and that copy did not have the last few keystrokes yet. The editor never looked at the store again, so this stayed unseen; with find and replace it would have shown as characters vanishing (the find count even flashed "No results"). Every edit now carries a number, a finished save records the number it saved, and an API copy no longer replaces the text of a block that has edits still on their way. Four regression tests (three fail without the fix).

**Measured** (build output, one run each, before this task vs now): entry chunk 281.91 → 287.42 kB, shared `useT-*.js` 188.51 → 190.10 kB, editor chunk 512.53 → 521.87 kB. Service-worker precache: 40 entries / 1791.55 KiB → 40 entries / 1808.80 KiB. Checked by eye in Chromium at 1100 px (light and dark) and 390 px, in Arabic (RTL), and in a code block.

**Known limitations**

- Table cells, board cards and math blocks are not searched or replaced.
- Undoing a replace restores whole blocks, so text typed into one of them after the replace is lost with it (the same trade-off as undoing a block-type change). Inside the find and replace fields `⌘Z` is the browser's own text undo.
- Adding a block moves focus to it about 150 ms later, so opening the bar within that time can lose its focus.
- The editor chunk is now about 522 kB and still triggers Vite's 500 kB warning (task `1.7`).
- Not verified: Firefox and Safari, real touch devices, a screen reader (only axe, roles and the live region are checked), Node 24 (run on Node 22.22.0), and speed on pages with thousands of blocks (matches are recomputed from all blocks whenever one changes).

## Task due dates and priority

**Changed**

- A checklist item can have a **due date** and a **priority** (High, Medium, Low). Both live on the block's content (`{ html, checked, due?, priority? }`), so there is no new entity: they are saved with the page, included in JSON backups, copied when a page is duplicated, and survive typing (list items already merge their content on every edit). `due` is a local calendar date, `"YYYY-MM-DD"`, with no time and no time zone.
- In the editor, each checklist item shows a compact date field and a priority menu at the end of the row. They stay out of sight until the row is hovered or focused, unless a value is set (and always show on touch screens); on a narrow screen they wrap under the text. Bulleted and numbered items do not get them. An open item that is past due or due today carries an "Overdue" / "Today" label in text, not only colour.
- The Tasks page has filter chips **Overdue, Today, Upcoming, No date** next to Open / Done / All. Each date chip shows how many _open_ tasks it holds. A second toggle, **Group tasks by Page | Due date**, switches between the old per-page list and groups in urgency order (Overdue, Today, Upcoming, No date, Done), sorted by due date and then priority; in that view each task names its page. Dates and priorities can be edited on the Tasks page too, and a failed save puts the old value back and shows the existing "Couldn't update that task." toast.
- `src/lib/tasks.ts` gained the pure logic, with today's date always passed in: `bucketTask`, `filterTasks(tasks, filter, todayKey)`, `countOpenByBucket`, `compareTasks`, `groupTasksByDue` and `applyTaskMeta`. `collectTasks` ignores a stored date that is not a real calendar day (`2026-02-30`) or a priority outside 1–3, so an old backup cannot break the page. `applyTaskMeta` removes a key when its value is `null`, so a cleared date leaves no `due: null` in storage.
- `src/api/tasks.ts` has `setTaskMeta(blockId, { due, priority })`. It rejects an invalid date or priority with a 400 and an unknown or non-checklist block with a 404, so bad values never reach storage.
- **Saving a page as a template drops the due dates** (`createTemplateFromPage`), because every page made from the template would otherwise start overdue. Priorities, text and checked state are kept.
- New shared pieces: `TaskMetaControls` (used by the editor and the Tasks page; the date is committed when the field loses focus or on Enter, so typing a date one segment at a time is never overwritten) and `DropdownMenuRadioGroup` / `DropdownMenuRadioItem` in `src/components/ui/dropdown-menu.tsx`. 15 new dictionary keys in each language (`tasks.*` and `task.*`).
- Tests: 809 → 893 (88 → 92 files). New: `TaskMetaControls.test.tsx` (19), `TasksRoute.test.tsx` (15), `BlockList.tasks.test.tsx` (7), and additions to `lib/tasks.test.ts`, `api/tasks.test.ts` (backup round trip, duplicate) and `api/templates.test.ts`. One Playwright flow was added (31 → 32): set a date and a priority on the Tasks page, see it under Overdue, group by date, reload. The existing Arabic flow already runs axe on the Tasks screen.

**Fixed**

- The checkbox on the Tasks page shrank next to a long task title (it was not `shrink-0`).
- The working folder this task started in held leftovers of an earlier, unfinished attempt that were **not** in the uploaded archive: `TaskMetaControls` with its test, `lib/dateKey.ts` (`isValidDateKey`) with its test, and new tests in `TasksRoute.test.tsx` and `BlockList.tasks.test.tsx`. They called code that did not exist yet, so `npm run typecheck` failed (23 errors) and 38 tests failed before any change. They are now complete and green; those tests were not edited, only added to. On top of the original archive, all of them are new files.

**Measured** (build output, one run each, before this task vs now): entry chunk 279.36 → 281.91 kB, shared `useT-*.js` 187.42 → 188.51 kB, editor chunk 512.09 → 512.53 kB. Service-worker precache: 38 entries / 1780.09 KiB → 40 entries / 1791.55 KiB (+11.5 KiB). Checked by eye in Chromium at 1280 px and 390 px, in light and dark, and in Arabic (RTL).

**Known limitations**

- Dates have no time of day and no time zone, and there are no reminders or recurring tasks yet (tasks `4.9` and `4.10`). "Today" is read from the clock each time the page renders, so a tab left open past midnight updates at its next render, not at midnight.
- On the Tasks page a task moves to its new group as soon as its date is saved, so a keyboard user who presses Enter in the date field loses focus on that row.
- The optional sidebar badge (overdue plus due-today count) was not built. Only checklist items have dates: Markdown export does not include them, and the database view does not show them.
- Filtering and grouping act on the loaded list; the page does not refresh tasks edited in another tab until it is reopened.
- In jsdom, axe reports the Tiptap field of a list item as having no accessible name; that was already so and is not caused by this change, so the new editor test checks only the new controls. The native date field looks and behaves like the browser's own (`mm/dd/yyyy` in an English locale, even in the Arabic interface).
- Not verified: Firefox and Safari date pickers, real touch devices, `npm audit` (no dependency changed), Node 24 (run on Node 22.22.0).

## Interface text moved into the dictionaries, with a guard test

**Changed**

- Every user-visible string now comes from `src/i18n/en.ts` and `ar.ts` through `t()`: 233 new keys (288 → 521 in each language), spread over about 40 source files (the page tree, page header, tags, templates, Trash, version history, graph, database table, board, table, image, file and video blocks, the selection toolbar, slash and wikilink menus, the update prompt and the confirm dialog). English text is unchanged character for character, apart from the highlight label noted under **Fixed**, so no existing test needed editing.
- `src/i18n/hardcodedStrings.test.ts` is the guard. It parses every app source file with the TypeScript compiler API and reports JSX text, text-bearing attributes (`aria-label`, `placeholder`, `title`, `alt`, `label`, `description`, …), literals inside `{cond ? "a" : "b"}` children, `toast("…")` messages `label:` / `placeholder:` / `aria-label:` properties (including `x ?? "fallback"` values) and constants named like copy (`PLACEHOLDERS`, `…_LABELS`, `…_TITLES`, `…_MESSAGES`, `…_HINTS`, `…_CAPTIONS`), where every string inside counts. Not scanned: tests, `src/test/`, `src/i18n/` and `src/api/` (the mock backend's seed pages are stored content). Allowed everywhere: the product name, sample web addresses, key caps (`⌘K`, `esc`), language names and the LaTeX sample `E = mc^2`.
- `src/i18n/hardcoded-allowlist.json` is the ratchet (file → allowed count). It is empty, so any new hard-coded string fails the test with the file, line and text; entries may be added temporarily but never raised.
- Slash commands use `labelKey` (a dictionary key) instead of `label`. Filtering moved to the pure `filterSlashCommands`: the visible name is matched in the interface language and with the shared Arabic-aware normaliser (so `/جدول` finds the table block), while the English keywords stay as aliases (`/h1`, `/todo` still work in Arabic).
- The two copies of the property-type list (page properties and the database table) became one `PROPERTY_TYPE_OPTIONS` in `src/lib/properties.ts`, with dictionary keys.
- `ConfirmDialog` takes its default button labels from the dictionary instead of English defaults.
- A property's select options can be separated by the Arabic comma `،` as well as `,` (`parseOptionList`).
- The table toolbar's two row-direction arrows flip in right-to-left layouts, and their Arabic labels say "before" and "after" instead of "left" and "right", because the table mirrors.
- `e2e/arabic.e2e.ts` (9 flows): six screens in Arabic with axe (workspace home, Tags, Templates, Trash, Tasks, not found), the sidebar, inserting a table by typing `/جدول`, and `/h1` still finding Heading 1 in the Arabic interface. `e2e/helpers.ts` gained `useArabic` and `expectNoAxeViolations`.
- `editorBlocksI18n.test.tsx` renders the editor block views and menus in Arabic and fails if any English interface text (any dictionary value whose Arabic differs) is still on screen. `filterSlashCommands.test.ts` and `constants.test.ts` cover the slash-menu search and the language of starter content.
- Found by looking at the Arabic editor in a browser, not by the first version of the scanner: the empty-paragraph hint ("Type '/' for commands…"), the heading, quote and callout placeholders and the "Block content" fallback name were English. They are dictionary keys now, and the scanner was widened (ARIA properties, `??` fallbacks, copy tables) so this class of string is caught from now on.
- Starter content follows the language: a board inserted from the slash menu gets its three columns in the interface language (`SlashCommandDef.emptyContent` takes the translate function), as does a column added with `+`.

**Fixed**

- The sidebar had several `nav` landmarks without a name (found by axe in the new Arabic flows, so it affected English too); each now has one.
- The `⌘K` hint in the top bar rendered as `K⌘` in right-to-left layouts; key caps now keep their direction.
- The highlight swatch labels were lower case in `aria-label` and capitalised in `title` ("yellow highlight" / "Yellow highlight"); both now use the capitalised dictionary text.
- Lint: a variable named `t` in `GraphView` shadowed the translate function; renamed.

**Measured** (build output, one run each, original archive vs now): the dictionaries used to sit in the entry chunk (`index-*.js`, 308.58 kB). With the editor and routes now importing many more keys they are in a shared chunk (`useT-*.js`, 187.42 kB, which also absorbed the former 132.05 kB `client-*.js`); the entry chunk is 279.36 kB. Entry plus shared chunk: 440.63 kB → 466.78 kB. Service-worker precache: 39 entries / 1756.11 KiB → 38 entries / 1780.09 KiB (+24.0 KiB). Both languages are still loaded together; loading Arabic only when chosen is a possible follow-up. The editor chunk is 512.09 kB (was 511.38 kB). Tests: 768 → 809 (84 → 88 files); end-to-end flows 22 → 31 (all passing on Chromium).

**Known limitations**

- Still English in the Arabic interface: error messages thrown by `src/api/` (for example a rejected backup file), the KaTeX error text, the demo and template pages (and boards created before this change), the " (copy)" suffix of a duplicated page, and the daily-note titles. Dates in Trash and Version history follow the browser's language, not the interface language (see tasks 6.3 and 6.4).
- The Arabic copy has not had a native-editor review (task 6.1, step 6).
- The scanner reads source text, so it cannot see English built at run time (string concatenation, text assembled from a variable).
- axe in the new Arabic flows skips `color-contrast` (still checked by eye) and `page-has-heading-one` (the empty Trash screen has no `h1`).
- Checked in Chromium only, at 1280 px; the narrow-width Arabic layout was not re-inspected.

## Crash recovery and visible save failures

**Changed**

- A render error no longer blanks the app. The page area of the shell (`AppShell`) sits inside an `ErrorBoundary` keyed by the router location, so a crash in one page shows the **recovery screen** (`RecoveryScreen`) in its place while the sidebar and top bar keep working; navigating to another page tries again by itself. A second boundary in `main.tsx` is the last resort for a crash of the shell or router. The recovery screen offers **Try again**, **Reload** (hands over a pending edit first), **Download backup** and **Go to workspace** (a plain link, so it works even when the router is what broke). It never shows error text or a stack trace.
- React 19's root options (`onCaughtError`, `onUncaughtError`, `src/errorReporting.ts`) write each error once to the console with its component stack. Nothing is sent anywhere.
- A save the device refuses (storage full, blocked) is no longer swallowed. `_mockDb.ts` records the failure, notifies subscribers (`mockDb.onPersistError`, read through `src/api/persistence.ts`) and a persistent banner (`PersistErrorBanner`, English and Arabic) offers **Download backup** and **Try saving again**. The editor's save indicator shows "Couldn't save" instead of "Saved" and goes back once a save succeeds (every save writes the whole database, so one success covers the earlier edits).
- One backup routine (`downloadWorkspaceBackup`, `src/hooks/useBackupDownload.ts`) now serves Settings, the recovery screen and the banner.
- At startup Loom asks the browser to treat its storage as durable (`navigator.storage.persist()`), once, and ignores the answer.

**Fixed**

- `mockDb.resetForTests()` cleared every persistence subscriber, including the editor store's, which lives as long as the app; two editor tests failed because of it. It now keeps subscribers, like `tabSync.resetForTests()`.

**Measured:** the main bundle grew from 302.91 kB to 308.58 kB (build output, one run).

**Known limitations**

- While saves fail, edits exist only in memory; closing the tab loses them. The banner exists so that a backup can be downloaded first.
- The whole-page fallback in `main.tsx` is not covered by an automated test; the boundary component it uses is.
- `navigator.storage.persist()` was only tested against a stub. Some browsers (Firefox, for one) may ask the person for permission; this was not checked in a real browser.
- Checked in Chromium only. A real full disk was simulated (a write that throws `QuotaExceededError`), not produced.

## Two tabs: no more silent overwrites

**Changed**

- Every save is now a compare-and-set in one IndexedDB transaction (`idbCommitIfRevision`): it writes the database and bumps a stored revision number (`loom-db-rev`) only if the revision is still the one this tab's data was loaded from. Of two tabs that start from the same revision, exactly one commits.
- After a commit a tab announces the new revision on a `BroadcastChannel` (`loom-db`, `src/api/tabSync.ts`). A tab that hears of a higher revision is _stale_: it stops writing, the editor's save indicator shows "Couldn't save" instead of "Saved", and a banner (`StaleTabBanner`, English and Arabic) offers **Reload** (hands over pending edits, then reloads) or **Keep this tab's version** (writes this tab's data over the other tab's and tells it). Nothing reloads by itself.
- A browser without `BroadcastChannel` falls back to the revision check made by every save: it still cannot overwrite newer data, but notices only at its next save. This path is unit-tested; it was not tried in a real old browser.
- Startup uses the same check. If two tabs start together on an empty browser, the loser reads again and adopts the winner's data (three attempts, then it carries on stale with what it read).

**Fixed**

- Saving is now allowed only after `initDb()` has loaded what is stored. Before, if reading IndexedDB failed at startup, a later save could replace the stored workspace with the in-memory demo data.

**Measured:** the main bundle grew from 301.31 kB to 302.91 kB (build output, one run).

**Known limitations**

- A stale tab keeps its unsaved edits in memory only; **Reload** discards them. Only the whole database is compared, not individual pages, so there is no per-page merge.
- **Keep this tab's version** replaces the other tab's changes without a preview.
- Checked in Chromium only (two tabs of one browser context). Different browsers or windows on other devices do not share this storage and are out of scope.

## Search: Arabic-aware matching

**Changed**

- Search, the `[[` / `@` page-link menu and the Graph filter now compare _folded_ text (`src/lib/normalizeText.ts`). Case, Latin accents, Arabic diacritics (harakat), tatweel, alef forms (`أ إ آ ٱ` → `ا`), alef maksura (`ى` → `ي`), ta marbuta (`ة` → `ه`) and Arabic-Indic / Persian digits no longer stop a match: `مدرسه` finds `المَدرَسة`, `2026` finds `٢٠٢٦`, `cafe` finds `Café`. The ta marbuta fold is lossy on purpose; folded text is only used for matching, never stored.
- Highlights are still drawn on the text the person wrote: a folded match is mapped back to the original string, and a match includes the diacritics that follow its last letter.
- The search index folds each title, block and tag once when it is built (the folded text of an unchanged block is cached with its plain text), and the offset map used for highlights is built only for the at most 20 results returned.
- Fuse now runs with `ignoreLocation: true`, and the matchers stop as soon as 20 results are collected.

**Fixed**

- A word more than about 35 characters into a block (or title) was not found, because Fuse scored it by its distance from the start of the text.
- The highlight inside a content snippet was one character too far to the right when the snippet window began on a space. `buildHighlightedSnippet` (`src/lib/blocks.ts`) now returns the snippet and the match offset together; `buildSnippet` is unchanged for callers that do not highlight.

**Measured** (2,000 pages × 10 blocks = 20,000 blocks, Node 22.22.0 under Vitest, eight prefix queries `p` → `planning`, same data and machine, only the option toggled): median time per search **92–117 ms with Fuse's location penalty → 168–173 ms with `ignoreLocation: true`**; building the index 187 ms → 162 ms (run-to-run noise). Correct matching of late words costs about 1.5–1.8× per search on a workspace of this size. These are single-machine numbers from a test run, not browser measurements.

**Known limitations**

- Hamza on waw/yeh (`ؤ`, `ئ`) and Persian letter variants (`ک`, `ی`) are not folded yet; each is one more entry in `ARABIC_FOLD`.
- The command-palette action list, the page-tag suggestions and the slash menu still compare with plain `toLowerCase()`; the slash menu is covered by task 2.15.
- Search time is now about 170 ms per query at 20,000 blocks, all of it inside Fuse. Moving search to a Web Worker (task 1.1, step 7) is the next lever and needs its own measurement.

## Search performance and fixes

**Changed**

- The command palette search keeps its index between keystrokes instead of rebuilding it on every call. The index is rebuilt only after the data changes (`mockDb.revision()` is bumped on every write, reset and startup load), and the plain text of unchanged blocks is reused. Search logic moved to the pure `src/lib/searchIndex.ts`; `src/api/search.ts` is now a thin cached wrapper and still exports `SearchResult`.
- Measured on 2,000 pages × 10 blocks (20,000 blocks), Node 24.21.0 under Vitest, eight prefix queries from `p` to `planning`: median time per search 153 ms → 65–71 ms; the first search after a write 212 ms → 124–129 ms; the very first search 141 ms → 160–174 ms because it now builds both indexes. These are single-machine numbers from a test run, not browser measurements.

**Fixed**

- Pages in the Trash (and their text and tags) no longer appear in search results.
- A capitalised tag query (`Guide`, `#Guide`) now finds a tag named `guide`.

**Known limitations**

- Time per search is now dominated by Fuse's own search over the content; a Web Worker was not added.
- ~~An exact match more than about 35 characters into a block is not found~~ — fixed in "Search: Arabic-aware matching" above.

## Maintenance

- Added `.nvmrc` (Node 24 LTS) and a troubleshooting entry for Vitest workers that exit at startup, which was reported on Windows with Node 26.x. The test suite passes (70 files, 565 tests) on Linux with Node 22.22.3, 24.21.0 and 26.11.1; the Windows crash has not been reproduced or root-caused.
- Deployment configuration: SPA fallback, long-lived caching for hashed assets, no-cache for the service worker and manifest, and basic security headers (`public/_redirects`, `public/_headers`, `vercel.json`). See "Deployment" in the root README.
- Patched `source-map-js` 1.2.1 → 1.2.2 in `package-lock.json` (GHSA-68fv-2mgg-jv7q); `npm audit` reports 0 vulnerabilities.
- Documentation reorganized under `docs/`: one changelog (this file), a documentation index and a skills guide.
- Moved the unused promo banner out of `public/` so it no longer ships in every build (about 1.5 MB).
- Root README: merged the two deployment sections, added technology badges, a troubleshooting table and the full list of verification commands. Documented that `npx tsc --noEmit` checks no files because the root `tsconfig.json` is a solution file; `npm run typecheck` is the real type check.

## Roadmap release

**Added**

- **Reliability:** every secondary screen is lazy-loaded with vendor chunks (main bundle 619 kB → 293 kB), the Trash screen is reachable from the sidebar, and backup files are validated with a Zod schema before a restore.
- **Editor:** syntax-highlighted code blocks, math equations (KaTeX), page covers, an image enlarge dialog, and YouTube embed and database blocks insertable from the slash menu.
- **Database view:** filters and group-by next to the existing sorting.
- **Workspace:** Tasks hub, daily-notes calendar (the Daily Notes list is mounted in the sidebar), four accent colors.
- **Data:** export a page as Markdown or HTML, export everything as a Markdown ZIP, import Markdown files, and a storage / offline / last-backup panel in Settings.
- **Quality:** axe accessibility tests, 17 Playwright browser tests, a bundled Arabic web font.
- **Dependencies:** Tiptap aligned on 3.31.4 (with an explicit `@tiptap/pm`), Vitest 4.1.11, jsdom 30.1.2. Development needs Node.js 22.22.2 or newer because of jsdom.

**Known limitations**

- Markdown import creates flat top-level pages and does not read `$$` equations back.
- Mermaid diagrams, tabs and split view are not included.
- Color contrast is checked by eye in a browser, not by axe (jsdom has no styles).
- Nothing was tested on a real phone, Safari or Firefox; the e2e suite runs in Chromium only.
- With npm 10, `npm install <pkg>` could crash with `Cannot read properties of null (reading 'edgesOut')` because the resolver pulled in Vitest 5 while walking optional peers. The lockfile was merged by hand and installs cleanly with `npm ci`.
- The lazy-loaded editor chunk (Tiptap and ProseMirror) is about 511 kB, which triggers Vite's 500 kB warning. It is only downloaded when a page is opened.

## Phases 7–8 — Page style and text highlight

- **Page style** (Type icon in the page header): per-page font (Default / Serif / Mono), text size (Small / Default / Large) and width (Standard / Full width). The header and editor share one hook, `usePageLayout`. Headings are em-based so they scale with the text size.
- Stored in a separate persisted store (`loom-page-view` in localStorage), not on the `Page` entity.
- **Highlight:** selection toolbar → Highlighter → four colors (yellow, green, blue, pink). Pick the applied color again or use the eraser to clear. Stored as `<mark data-color="...">`; unknown colors fall back to yellow. Colors are design tokens with separate light and dark values, and highlights keep their background when printing.
- A small custom Tiptap mark is used, so `@tiptap/extension-highlight` is not needed.

**Known limitations**

- Page style is per device and browser: it is not exported, backed up, duplicated with the page or synced.
- Markdown export keeps the text of a highlight but drops the highlight itself.
- The toolbar's color picker is not unit-tested (Tiptap's BubbleMenu needs real layout); the mark itself is.
- Highlight legibility in both themes and the page-style dialog at phone width are checked by eye only.

## Phases 5–6 — Focus mode and Print / PDF

- **Focus mode:** `⌘⇧F` / `Ctrl+Shift+F`, a top-bar button, or "Toggle focus mode" in the command palette hides the top bar and sidebar. A dimmed "Exit focus" button stays in the corner. Session-only, not persisted.
- **Print / Save as PDF:** page menu → "Print / Save as PDF" (or the browser's `⌘P`). The page flows across paper, blocks avoid splitting, app chrome is hidden, and the dark theme switches to light while printing (`beforeprint` / `afterprint`).

**Known limitations**

- Not tried in a real print preview (jsdom has no layout or print). Check long pages, tables, images and dark mode.
- `Escape` does not exit focus mode (it would clash with the slash menu and dialogs); use `⌘⇧F` or the button.
- Pages print without a header or footer of their own; the browser adds its own.

## Phase 4 — Page outline

- "On this page" panel above the editor when a page has two or more headings (H1–H3, including inside expanded toggles). Collapsible, keyboard accessible and RTL-safe.
- Click scrolls smoothly (instantly when the user prefers reduced motion). The current section is highlighted with bold and a border, not color alone, via `IntersectionObserver`.
- Derived from blocks on every render and never stored. Headings inside collapsed toggles are omitted.
- `BlockRow` gets `data-block-id` and `scroll-mt-20` so headings land below the top bar.

**Known limitations**

- Inline panel, not a floating side rail.
- Not checked with real scrolling (jsdom has no layout); the active-section logic is untested beyond its guards.

## Phase 3 — Undo / redo across blocks

- `⌘Z` / `⌘⇧Z` (`Ctrl+Y`) undo and redo structural edits: add, delete, convert type, move (menu and drag-and-drop) and paste (one step for the whole paste).
- Typing keeps each block's own undo; when a block has nothing left to undo, `⌘Z` falls through to the block-level history.
- Undo / Redo buttons in the page header (labels show what will be reversed; they work on touch devices).
- History is per page (cleared on navigation) and capped at 100 steps.
- Delete keeps text typed less than 600 ms earlier and cancels its queued save (previously could flash "Couldn't save"). The delete toast's Undo and `⌘Z` no longer double-restore.

**Known limitations**

- Content edits of non-text blocks (table cells, board cards, code, image caption) are not in this history; their inputs use the browser's own undo.
- Moving between different parents and page-level actions (rename, tags, move page) are not covered.
- Covered by unit tests only (history logic and shortcut hook); not exercised in a real browser.

## Phase 2 — Smart paste

Pasting into a text block now produces:

- Markdown (headings, lists, checklists, quotes, code fences, tables) → real blocks, with `[[Page]]` links resolved to existing pages.
- A lone YouTube URL → a video embed block.
- A copied image (no text on the clipboard) → an image block, with the same 1.5 MB cap as uploads.
- Plain text with blank lines → one paragraph block per paragraph.
- Rich HTML from the web, Word or Excel keeps the editor's own handling (except VS Code, whose plain-text copies are treated as source).

An empty block is replaced by the first pasted block; otherwise blocks are inserted after it. Maximum 100 blocks per paste.

Refactor: the duplicated upload helpers in `ImageBlockView` and `FileBlockView` moved to `features/editor/uploads.ts`.

**Known limitations**

- Pasting into the middle of a non-empty block inserts the blocks after it; the block's own text is not split.
- Inline-only Markdown (`**bold**`, `[link](url)`) with no block markers is left to the default paste.
- Blocks are created one request at a time (no batch API), so a large paste appears progressively.
- Clipboard events are not exercised in jsdom or the e2e suite; the logic is unit-tested, the Tiptap wiring is not.

## Phase 1 — RTL / Arabic support

- Settings → "Language & direction" mirrors the whole UI (`<html dir>` and `lang`), is persisted, and is applied before first paint (`index.html`).
- Physical Tailwind classes (`left`, `right`, `ml`, `pr`, `border-l`, `text-left`) became logical ones (`start`, `end`, `ms`, `pe`, `border-s`, `text-start`).
- `dir="auto"` on editor blocks, the page title, board, table and database inputs, and the palette search. Code blocks stay `dir="ltr"`.
- Direction-aware table column resize (drag and arrow keys), mobile drawer slide, Radix dropdown menus and chevrons (`rtl:-scale-x-100`).

**Known limitations**

- The Graph View canvas, slash and wikilink popup placement at the caret, and the quote block's border side follow the UI direction, not the block's own text direction.
