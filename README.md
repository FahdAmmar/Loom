<div align="center">

<img src="public/pwa-192x192.png" alt="Loom logo" width="96" height="96" />

# Loom

**A calm knowledge workspace that weaves structured pages into a living graph of ideas.**

Local-first · Offline-capable · Arabic (RTL) ready · Zero backend

<br />

[![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript_6-20232A?style=flat-square&logo=typescript&logoColor=3178C6)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite_8-20232A?style=flat-square&logo=vite&logoColor=646CFF)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-20232A?style=flat-square&logo=tailwindcss&logoColor=06B6D4)](https://tailwindcss.com)
[![React Router](https://img.shields.io/badge/React_Router_8-20232A?style=flat-square&logo=reactrouter&logoColor=CA4245)](https://reactrouter.com)
[![Tiptap](https://img.shields.io/badge/Tiptap_3-20232A?style=flat-square)](https://tiptap.dev)
[![Zustand](https://img.shields.io/badge/Zustand_5-20232A?style=flat-square)](https://zustand.docs.pmnd.rs)
[![d3-force](https://img.shields.io/badge/d3--force-20232A?style=flat-square&logo=d3&logoColor=F9A03C)](https://d3js.org/d3-force)
[![PWA](https://img.shields.io/badge/PWA-20232A?style=flat-square&logo=pwa&logoColor=5A0FC8)](https://vite-pwa-org.netlify.app)

[![Vitest](https://img.shields.io/badge/unit_tests-2251_passing-6E9F18?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev)
[![Playwright](https://img.shields.io/badge/e2e-34_passing-2EAD33?style=flat-square)](https://playwright.dev)
[![oxlint](https://img.shields.io/badge/oxlint-0_warnings-success?style=flat-square&logo=oxc&logoColor=white)](https://oxc.rs)
[![Prettier](https://img.shields.io/badge/code_style-prettier-F7B93E?style=flat-square&logo=prettier&logoColor=black)](https://prettier.io)
[![Node.js](https://img.shields.io/badge/node-%E2%89%A5_22.22.2-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)

<br />

[Screenshots](#-screenshots) ·
[Features](#-features) ·
[Tech Stack](#-tech-stack) ·
[Getting Started](#-getting-started) ·
[Architecture](#-architecture) ·
[Quality](#-quality-gates) ·
[Deployment](#-deployment) ·
[Troubleshooting](#-troubleshooting) ·
[Limitations](#-known-limitations)

</div>

---

## 📖 About

Loom combines two ways of thinking in one tool: a **hierarchical page tree** for structure and a **force-directed graph** for connections. Write in a block-based editor, link ideas with `[[wikilinks]]`, and watch your notes grow into a navigable map.

Everything runs **entirely in the browser**. Your data lives in IndexedDB on your device, nothing is sent to a server, and the app keeps working offline once installed.

The data layer (`src/api/`) is written with the exact async shape of a real REST API. When a backend is needed, only that folder has to change.

## 🖼️ Screenshots

All images are real captures of the running app (demo workspace, 1440×900 desktop and 390×844 mobile).

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-editor-light.png" alt="Block editor in light mode with outline, tags and properties" /><br /><sub><b>Block editor</b> — light theme, outline, tags and properties</sub></td>
    <td width="50%"><img src="docs/screenshots/02-board-dark.png" alt="Kanban board and backlinks in dark mode" /><br /><sub><b>Kanban board and backlinks</b> — dark theme</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/03-graph-dark.png" alt="Force-directed knowledge graph of linked pages" /><br /><sub><b>Knowledge graph</b> — live d3-force layout with draggable nodes</sub></td>
    <td width="50%"><img src="docs/screenshots/04-database-light.png" alt="Database view with filters and grouping" /><br /><sub><b>Database view</b> — sortable, filterable, groupable</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/05-search-dark.png" alt="Command palette with fuzzy search" /><br /><sub><b>Command palette</b> — fuzzy search with <code>Ctrl/⌘ + K</code></sub></td>
    <td width="50%"><img src="docs/screenshots/06-arabic-rtl.png" alt="Full right-to-left layout with the Arabic interface" /><br /><sub><b>Arabic (RTL)</b> — fully mirrored layout</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/07-mobile-dark.png" alt="Loom on a mobile screen in dark mode" width="260" /><br />
  <sub><b>Responsive</b> — works on small screens</sub>
</p>

## ✨ Features

### ✍️ Editor

- **21 block types:** paragraph, headings 1–3, bulleted / numbered / checklist, quote, callout, toggle, code, divider, image, file, table, Kanban board, YouTube embed, database view, a **table of contents** (a live list of the page's headings, placed where you want it), **math equations** (KaTeX, loaded on demand) and a **page embed** (another page or one of its heading sections, shown read-only)
- **Syntax-highlighted code blocks** in 23 languages (JavaScript, TypeScript, Python, Java, C#, C / C++, Go, Rust, PHP, Kotlin, Swift, Ruby, SQL, Bash, PowerShell, YAML, JSON, HTML / XML, CSS, Markdown, Dockerfile, Diff and INI / TOML); each loads only when used. A **Copy** button, optional **line numbers** (the code then scrolls sideways instead of wrapping) and a **wrap** toggle, saved with the block
- **Images** open in an accessible full-size dialog
- **Rich text** with bold, italic, underline, strikethrough, inline code and four highlight colours
- **Slash menu** (`/`) to insert any block, plus Markdown shortcuts such as `**bold**`
- **Drag and drop** reordering with screen-reader announcements
- **Smart paste:** Markdown becomes real blocks, a YouTube URL becomes an embed, a copied image becomes an image block
- **Undo / redo across blocks** for add, delete, convert, move, paste, bulk actions and find-and-replace
- **Multi-block selection** with turn-into, move, copy and delete
- **Page outline** ("On this page") with scroll tracking
- **Word count and reading time** under the title (Arabic and English counted correctly; code and math blocks are left out)
- **Find and replace in a page** (`⌘/Ctrl + F`): highlights every match in text blocks and code, steps through them (`⌘/Ctrl + G`), supports match case and whole word, ignores Arabic diacritics, and **Replace all** is a single undo step

### 🔗 Connections

- **Wikilinks** via `[[` or `@`, with automatic **backlinks**
- **Heading links:** `[[Page#` lists that page's headings; the chip opens the page scrolled to the heading and flashes it
- **Block links:** `[[Page^` lists that page's blocks, and **Copy link to block** in the block menu gives a chip you can paste anywhere; a chip whose block was deleted looks spent and still opens the page
- **Page embeds:** `![[Page]]` (or `![[Page#` for one heading section, or the slash menu's **Embed page**) shows another page's content inside a page, read-only, with an **Open** button; a page cannot embed itself, embeds inside embeds stop at two levels, and an embed counts as a link for backlinks and the graph
- **Page aliases:** other names for a page (up to 10) that search, the `[[` menu and unlinked mentions understand
- **Global graph** powered by a live d3-force simulation with draggable nodes
- **Local graph:** direct and two-step neighbours of the current page
- **Tags** and typed **page properties** (text, number, date, select, multi-select, URL, relation, checkbox)
- **Database view:** child pages as a table with derived columns, **sorting, filters** (AND, typed operators) and **group by** any column; the settings are saved in the block and one block can hold several named **views**, as a table or as a **board** (cards in one column per choice of a Select property, moved by drag, keyboard or a "Move to…" menu; placed by hand inside a column, sorted by any property, and new choices can be added from the board) or a month **calendar** (pages on the day of a Date property, a "No date" tray, dragged, moved by keyboard or changed from a menu) or a **gallery** (every page as a card link with its cover, icon, title and up to three chosen properties); a table also shows a **summary row**: the row count and, under each column, a count, sum, average, minimum, maximum or percent checked that follows the filters and is saved with the view

### 🗂️ Organisation

- **Home screen:** today's note in one click, open tasks that are overdue or due today, recent pages and favorites
- Nested page tree, **favorites**, **recents** and **daily notes** with a month **calendar** (days with a note are marked)
- **Tasks hub:** every checklist item from every page in one place, filterable by open / done and by **overdue / today / upcoming / no date**, with **due dates and priorities** (set in the editor or on the page) and a **group by page or by due date** toggle
- **Tabs:** open pages in tabs (⌘/Ctrl-click or middle-click a link, or **Open in new tab**), switch with `Alt`+`1`…`9`, reorder, close with `Delete`; tabs are remembered on this device and close with their page
- **Split view:** a second page beside the one you are editing, read-only, with **Open here** to swap them (screens 1024 px or wider)
- **Page covers** (six built-in gradients) next to page icons
- **Templates:** save any page as a template; 8 ready-made templates included (meeting notes, project brief, weekly planner, and more)
- **Trash** screen with soft-delete, restore and permanent delete
- **Version history:** up to 20 restorable checkpoints per page

### 🔍 Search

- **Command palette** (`⌘K` / `Ctrl+K`) with fuzzy search powered by Fuse.js; matching ignores case, accents, Arabic diacritics and common Arabic spelling variants (`مدرسه` finds `المَدرَسة`)
- Search filters: `in:title`, `in:content`, `in:tag`, `updated:today|week|month|7d`

### 🌍 Accessibility, i18n and design

- **Tab title** names every screen ("Tasks — Loom") in the interface language, and a page by its own title, for history entries and screen readers
- **Full RTL layout** and an **Arabic interface** (English fallback; `src/i18n/hardcodedStrings.test.ts` fails when a new hard-coded English string is added) with a bundled Arabic web font (Noto Sans Arabic)
- **Light, dark and system themes**, applied before first paint to avoid flashes, plus four **accent colors**
- Logical CSS properties, `dir="auto"` per block, semantic HTML, visible focus states, and ARIA only where needed
- **Focus mode** (`⌘⇧F`), **print / save as PDF** with a print-safe light theme, and per-page **font, size and width**
- First-run **welcome tour** and a keyboard-shortcuts dialog

### 📦 Data and offline

- **IndexedDB persistence** with automatic migration from legacy localStorage data
- **Safe with two tabs:** every save is checked against a revision number, so a second tab cannot silently overwrite the first. A tab that is behind stops saving and shows a banner offering **Reload** or **Keep this tab's version**; it never reloads by itself
- **A crash does not blank the app:** a render error inside a page shows a recovery screen in place of that page only (the sidebar and top bar stay), with **Try again**, **Reload**, **Download backup** and **Go to workspace**; moving to another page recovers by itself. The error itself is written to the browser console, never shown
- **Failed saves are visible:** if the device refuses a write (storage full or blocked), a banner says so and offers **Download backup** and **Try saving again**, and the editor's save indicator shows an error instead of "Saved". At startup Loom also asks the browser to keep its storage from being evicted (best effort)
- **Export a page** as Markdown or a standalone HTML file; **export every page** as one Markdown ZIP
- **Import Markdown files** as pages; `[[wikilinks]]` between files are linked, and missing targets get placeholder pages
- **JSON workspace backup / restore**, validated against a schema before anything is replaced
- **Status panel** in Settings: online state, storage used, and a reminder when the last backup is old
- **Installable PWA** with an offline-ready service worker and a user-controlled "new version available" prompt, so edits are never interrupted by an automatic reload

## 🧰 Tech Stack

| Area                     | Technologies                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UI and routing**       | [![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev) [![React Router](https://img.shields.io/badge/React_Router_8-20232A?style=flat-square&logo=reactrouter&logoColor=CA4245)](https://reactrouter.com)                                                                                                                                                                                                                                               |
| **Language**             | [![TypeScript](https://img.shields.io/badge/TypeScript_6-20232A?style=flat-square&logo=typescript&logoColor=3178C6)](https://www.typescriptlang.org)                                                                                                                                                                                                                                                                                                                                                                       |
| **Build and PWA**        | [![Vite](https://img.shields.io/badge/Vite_8-20232A?style=flat-square&logo=vite&logoColor=646CFF)](https://vite.dev) [![vite-plugin-pwa](https://img.shields.io/badge/vite--plugin--pwa_+_Workbox-20232A?style=flat-square&logo=pwa&logoColor=5A0FC8)](https://vite-pwa-org.netlify.app)                                                                                                                                                                                                                                   |
| **Styling**              | [![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-20232A?style=flat-square&logo=tailwindcss&logoColor=06B6D4)](https://tailwindcss.com) [![Radix UI](https://img.shields.io/badge/Radix_UI-20232A?style=flat-square&logo=radixui&logoColor=white)](https://www.radix-ui.com) [![Lucide](https://img.shields.io/badge/Lucide_icons-20232A?style=flat-square&logo=lucide&logoColor=white)](https://lucide.dev)                                                                                                    |
| **Editor**               | [![Tiptap](https://img.shields.io/badge/Tiptap_3-20232A?style=flat-square)](https://tiptap.dev) [![ProseMirror](https://img.shields.io/badge/ProseMirror-20232A?style=flat-square&logo=prosemirror&logoColor=white)](https://prosemirror.net)                                                                                                                                                                                                                                                                              |
| **State**                | [![Zustand](https://img.shields.io/badge/Zustand_5-20232A?style=flat-square)](https://zustand.docs.pmnd.rs)                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Graph**                | [![d3-force](https://img.shields.io/badge/d3--force-20232A?style=flat-square&logo=d3&logoColor=F9A03C)](https://d3js.org/d3-force)                                                                                                                                                                                                                                                                                                                                                                                         |
| **Drag and drop**        | [![dnd-kit](https://img.shields.io/badge/dnd--kit-20232A?style=flat-square)](https://dndkit.com)                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Search**               | [![Fuse.js](https://img.shields.io/badge/Fuse.js-20232A?style=flat-square)](https://www.fusejs.io)                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Markdown, math, code** | [![marked](https://img.shields.io/badge/marked-20232A?style=flat-square&logo=markdown&logoColor=white)](https://marked.js.org) [![KaTeX](https://img.shields.io/badge/KaTeX-20232A?style=flat-square)](https://katex.org) [![highlight.js](https://img.shields.io/badge/highlight.js-20232A?style=flat-square)](https://highlightjs.org) [![fflate](https://img.shields.io/badge/fflate-20232A?style=flat-square)](https://github.com/101arrowz/fflate)                                                                    |
| **Validation, security** | [![Zod](https://img.shields.io/badge/Zod-20232A?style=flat-square&logo=zod&logoColor=3E67B1)](https://zod.dev) [![DOMPurify](https://img.shields.io/badge/DOMPurify-20232A?style=flat-square)](https://github.com/cure53/DOMPurify)                                                                                                                                                                                                                                                                                        |
| **Data**                 | [![IndexedDB](https://img.shields.io/badge/IndexedDB-20232A?style=flat-square)](https://developer.mozilla.org/docs/Web/API/IndexedDB_API)                                                                                                                                                                                                                                                                                                                                                                                  |
| **Testing**              | [![Vitest](https://img.shields.io/badge/Vitest_4-20232A?style=flat-square&logo=vitest&logoColor=6E9F18)](https://vitest.dev) [![Testing Library](https://img.shields.io/badge/Testing_Library-20232A?style=flat-square&logo=testinglibrary&logoColor=E33332)](https://testing-library.com) [![Playwright](https://img.shields.io/badge/Playwright-20232A?style=flat-square)](https://playwright.dev) [![axe-core](https://img.shields.io/badge/axe--core-20232A?style=flat-square)](https://github.com/dequelabs/axe-core) |
| **Code quality**         | [![oxlint](https://img.shields.io/badge/oxlint-20232A?style=flat-square&logo=oxc&logoColor=white)](https://oxc.rs) [![Prettier](https://img.shields.io/badge/Prettier_+_Tailwind_plugin-20232A?style=flat-square&logo=prettier&logoColor=F7B93E)](https://prettier.io)                                                                                                                                                                                                                                                     |

Other dependencies: `class-variance-authority`, `clsx`, `tailwind-merge`, [Fontsource](https://fontsource.org) Noto Sans Arabic (variable), jsdom and fake-indexeddb for tests. The YouTube embed uses a sandboxed iframe.

## 🚀 Getting Started

**Prerequisites:** Node.js 22.22.2 or newer (Node 24 LTS recommended; `.nvmrc` selects it for fnm and nvm), and npm.

```bash
git clone <your-repo-url> loom
cd loom
npm ci
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`).

### Scripts

| Command                           | Description                                                            |
| --------------------------------- | ---------------------------------------------------------------------- |
| `npm run dev`                     | Start the Vite dev server                                              |
| `npm run build`                   | Type-check, then create a production build in `dist/`                  |
| `npm run preview`                 | Serve the production build locally                                     |
| `npm run typecheck`               | `tsc -b --noEmit` (app and Node configs)                               |
| `npm run lint`                    | Run oxlint                                                             |
| `npm test` / `npm run test`       | Run the Vitest suite once (both names run the same script)             |
| `npm run test:e2e`                | Build, serve the production build and run the Playwright browser tests |
| `npm run test:watch`              | Vitest in watch mode                                                   |
| `npm run format` / `format:check` | Write / check Prettier formatting                                      |

## 🏗️ Architecture

```mermaid
flowchart LR
  UI["Features and components"] --> Stores["Zustand stores"]
  UI --> Lib["lib/ (pure functions)"]
  Stores --> API["api/ (REST-shaped layer)"]
  API --> IDB[("IndexedDB")]
```

Key rules the codebase follows:

- **`src/api/` is the only layer that touches persistence.** Functions are async and shaped like real REST calls, so a future backend only replaces this folder.
- **Derived data is never stored twice.** The page tree, backlinks and graph layout are computed from flat state.
- **`src/lib/` is pure functions only.** No React and no store access, which keeps the logic easy to test first.
- **Feature-first structure.** Each `src/features/<name>/` owns its components and a README describing what is real and what is a placeholder.
- **State is split by who needs it.** Local UI state stays in `useState`; shared state lives in focused Zustand stores.

### Project structure

```text
src/
├── api/          # REST-shaped data layer over IndexedDB
├── components/   # Shared UI (button, dialog, toast, ...)
├── features/     # editor, graph, search, pages, workspace, templates, ...
├── hooks/        # Reusable React hooks
├── i18n/         # English and Arabic dictionaries, plus the hard-coded string guard
├── layouts/      # App shell, sidebar, top bar
├── lib/          # Pure, framework-free helpers
├── routes/       # Route-level screens
├── stores/       # Zustand stores
├── test/         # Test setup and shared fixtures
└── types/        # Shared entity types
e2e/              # Playwright browser tests (run against the production build)
docs/             # Changelog, documentation index, screenshots
public/           # Static assets, PWA icons, host configuration (_headers, _redirects)
```

## ✅ Quality Gates

Every change must pass four gates, in order:

| #   | Gate       | Command             | Requirement              |
| --- | ---------- | ------------------- | ------------------------ |
| 1   | Type check | `npm run typecheck` | 0 errors                 |
| 2   | Lint       | `npm run lint`      | 0 errors, 0 warnings     |
| 3   | Tests      | `npm test`          | all passing (2251 tests) |
| 4   | Build      | `npm run build`     | completes cleanly        |

Run these as well before a release:

| Check            | Command                                 | Requirement                    |
| ---------------- | --------------------------------------- | ------------------------------ |
| End-to-end tests | `npm run test:e2e`                      | all passing (90 flows)         |
| Formatting       | `npm run format:check`                  | no files reported              |
| Dependencies     | `npm audit`                             | 0 vulnerabilities              |
| E2E type check   | `npx tsc -p e2e/tsconfig.json --noEmit` | 0 errors (not part of the app) |

> **Use `npm run typecheck`, not `npx tsc --noEmit`.** The root `tsconfig.json` is a solution file (`"files": []` plus project references), so a bare `npx tsc --noEmit` checks no source files and always succeeds. `npm run typecheck` runs `tsc -b --noEmit` and checks the app (`tsconfig.app.json`) and the Vite config (`tsconfig.node.json`).

Unit tests are co-located with the code they cover (165 files) and use shared fixtures from `src/test/fixtures.ts`. Key components are also checked with axe (`src/test/a11y.test.tsx`). `npm run test:e2e` drives the production build in Chromium (86 flows, including the offline service worker, two browser tabs, tabs and a read-only split view, crash recovery, a refused save, the Arabic interface with axe, task due dates, board moves by menu, keyboard and mouse, placing a card inside its column, sorting a board, adding a choice from it, giving pages dates on a calendar by menu, keyboard and mouse, a gallery with card properties, table summaries, a table-of-contents block, a code block with line numbers and copy, heading links, block links and page embeds, multi-select, URL and relation properties, the tab title on every screen, the word count, the Home screen, exports and imports).

## 🌐 Deployment

Loom is a static single-page app: `npm run build` produces everything in `dist/`, and no server or environment variables are needed.

- **Host it at a domain root.** The build uses absolute `/assets/...` paths.
- **Serve over HTTPS.** Service workers (offline support) do not run on plain HTTP, except on `localhost`.
- **Rewrite unknown paths to `/index.html`.** The app uses client-side routing, so a refresh on `/w/default/graph` would otherwise return a 404.
- **Never cache `sw.js` and `manifest.webmanifest`** (`Cache-Control: no-cache`), or users keep an old version after an update. Hashed files under `/assets/` can be cached as immutable.

Ready-made configuration is included:

| Host                      | File                                                                           |
| ------------------------- | ------------------------------------------------------------------------------ |
| Netlify, Cloudflare Pages | [`public/_redirects`](public/_redirects), [`public/_headers`](public/_headers) |
| Vercel                    | [`vercel.json`](vercel.json)                                                   |

**Vercel.** Import the repository; no dashboard settings and no environment variables are needed. `vercel.json` sets the Vite preset, `npm ci`, `npm run build` and the `dist` output folder, so the build is the same one you run locally. Vercel does not read `.nvmrc`: the Node version comes from `engines.node` in `package.json` (`^22.22.2 || ^24.15.0 || ^26.0.0`), which Vercel resolves to the newest of those it offers (26.x). To pin one major, set it to for example `"24.x"`. The SPA rewrite skips `/assets/`, so a hashed file that no longer exists is a 404 and not HTML under a `.js` name.

For nginx, the equivalent is:

```nginx
location / { try_files $uri /index.html; }
location = /sw.js { add_header Cache-Control "no-cache"; }
location = /manifest.webmanifest { add_header Cache-Control "no-cache"; }
```

Check a production build locally with `npm run build && npm run preview`.

## 🔐 Security Notes

- Stored rich text is **sanitized with DOMPurify** before being rendered as HTML, and HTML is parsed through an inert `DOMParser` rather than `innerHTML`.
- Backup files are validated with a Zod schema; Markdown and HTML exports sanitize page content, and KaTeX runs with `trust: false`.
- The YouTube embed uses `youtube-nocookie.com` inside a **restricted iframe sandbox**.
- All data stays on the user's device. No credentials, tokens or secrets exist in the project, and no `.env` file is needed.
- A **Content-Security-Policy** is set by `public/_headers` (Netlify, Cloudflare Pages) and `vercel.json` (Vercel), with the same value, which a test compares: scripts only from the app's own origin (no inline script, no eval), no plugins, no framing of the app, and only the YouTube privacy host may be framed. It still allows inline styles and remote images.
- `npm audit --omit=dev` reports 0 vulnerabilities (what ships to users). The full `npm audit` reports 7 advisories (3 low, 4 moderate) in the build toolchain, through `vite-plugin-pwa` and `workbox-build`; they never reach the browser, and the suggested forced fix changes the `vite-plugin-pwa` version, so it is a decision for a later release.
- Render errors are logged to the console only (no remote logging); the recovery screen never shows error text or a stack trace.

## 🩺 Troubleshooting

| Symptom                                                               | Cause and fix                                                                                                                       |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm warn EBADENGINE` for `jsdom` and related packages                | Your Node.js is older than 22.22.2. The test environment (jsdom 30) requires Node `^22.22.2 \|\| ^24.15.0 \|\| >=26`. Upgrade Node. |
| `npx tsc --noEmit` passes but never reports errors                    | It checks no files (see [Quality Gates](#-quality-gates)). Use `npm run typecheck`.                                                 |
| `npm run test:e2e`: browser executable not found                      | Run `npx playwright install chromium`, or point `PLAYWRIGHT_CHROMIUM_PATH` at an installed Chromium.                                |
| `npm run test:e2e`: Chromium fails to start in a container or as root | Set `CI=1` so the config adds `--no-sandbox` (this also enables one retry and the GitHub reporter).                                 |
| E2E tests run against an outdated build                               | A preview server is already listening on port 4173 and is reused when `CI` is unset. Stop it, then run the tests again.             |
| `npm install <package>` crashes with `reading 'edgesOut'` on npm 10   | Known npm resolver bug (see [`docs/CHANGELOG.md`](docs/CHANGELOG.md)). Install the existing dependencies with `npm ci`.             |
| Users keep seeing an old version after a deployment                   | `sw.js` or `manifest.webmanifest` is being cached. Serve both with `Cache-Control: no-cache` (see [Deployment](#-deployment)).      |
| A page refresh returns 404 on a deep link                             | The host does not rewrite unknown paths to `/index.html` (see [Deployment](#-deployment)).                                          |

### `npm test` ends with `Worker exited unexpectedly`

If `npm test` prints dozens of `Worker forks emitted error` / `Worker exited unexpectedly` entries and `Test Files  no tests`, the Vitest worker process is dying while it starts, before any test code runs. This was reported on Windows with Node.js 26.x. The suite itself passes on Linux with Node 26.12.1 (157 files, 2098 tests, no test slower than 1 s), and `package-lock.json` already lists the Windows binaries of every native dependency, so the cause on Windows is not confirmed.

Node 25 and later ships an experimental `localStorage` global that is unusable without `--localstorage-file`; it printed `ExperimentalWarning: localStorage is not available` once per test worker and kept jsdom from providing its own. The Vitest config now starts the workers with `--no-experimental-webstorage` (only when the running Node knows the flag), so jsdom's `localStorage` is used and the warning is gone. This is not known to be the cause of the Windows crash.

On Windows 11 (build 26300) with Node 26.12.1, `npx vitest run src/lib/url.test.ts --environment node` passes, while the default jsdom environment ends with `no tests` and one error per test file within seconds. The workers therefore start, and the failure is tied to the jsdom environment. The cause is not found yet. A `--no-maglev` worker flag was tried and removed: it made `--pool=threads` fail with `ERR_WORKER_INVALID_EXEC_ARGV`, and nothing showed that it helped.

1. Run on an LTS release first: install Node 24 (nodejs.org, nvm-windows, fnm or Volta; fnm and nvm read `.nvmrc`), then run `npm ci` and `npm test` again.
2. If it still fails, find the layer that crashes:
   - `node --input-type=module -e "import { JSDOM } from 'jsdom'; new JSDOM('<p>ok</p>'); console.log('jsdom ok')"` runs jsdom alone, without Vitest.
   - `npx vitest run src/lib/url.test.ts --environment node` runs Vitest without jsdom.
   - `npx vitest run src/lib/url.test.ts --pool=threads` uses worker threads instead of child processes.
3. Look above the `Unhandled Error` blocks in the log: anything the crashing worker printed appears there, and it is the most useful detail to include in a bug report.
4. Include `node -v`, the Windows version (`winver`), the CPU core count, and the first 40 lines of `npx vitest run src/lib/url.test.ts` in the report. In `cmd.exe` use `npx vitest run src/lib/url.test.ts > test.log 2>&1` and open `test.log`; `Get-Content` exists only in PowerShell.

## ⌨️ Keyboard Shortcuts

| Shortcut                   | Action                      |
| -------------------------- | --------------------------- |
| `⌘/Ctrl` + `K`             | Command palette             |
| `⌘/Ctrl` + `N`             | New page                    |
| `⌘/Ctrl` + `⇧` + `F`       | Toggle focus mode           |
| `⌘/Ctrl` + `F`             | Find and replace in a page  |
| `⌘/Ctrl` + `G` / `⇧` + `G` | Next / previous match       |
| `/`                        | Insert a block              |
| `[[` or `@`                | Link to a page              |
| `![[`                      | Embed a page                |
| `⌘/Ctrl` + `B` / `I` / `U` | Bold / italic / underline   |
| `⌘/Ctrl` + `E`             | Inline code                 |
| `⌘/Ctrl` + `Z` / `⇧` + `Z` | Undo / redo                 |
| `Esc` (inside a block)     | Start multi-block selection |
| `Alt` + `1`–`9`            | Show tab 1–8 (`9` = last)   |
| `Delete` (on a tab)        | Close the tab               |
| `⌘/Ctrl` + click a link    | Open the page in a new tab  |

## ⚠️ Known Limitations

- **Client-only:** there is no sync between devices. Use JSON backup and restore to move data.
- **Two tabs** are detected through `BroadcastChannel`; a browser without it still never overwrites newer data, but only notices at the next save. A tab that is behind does not save until you choose, and **Reload** discards its unsaved edits.
- **Failed saves:** while the device refuses writes, edits exist only in memory and are lost if the tab is closed; the banner offers a backup download for that reason. A crash of the app shell or router itself falls back to a whole-page recovery screen (wired in `main.tsx`, not covered by an automated test). The durable-storage request is best effort and was only tested against a stub: a browser may ask the person for permission or refuse.
- **Page style** (font, size, width) is stored per device and is not included in exports.
- **Arabic interface:** every interface string comes from the dictionaries (a test fails if English text is hard-coded again). Still English: error messages from `src/api/` (such as a rejected backup file), the KaTeX error text, demo and template pages (and boards created before the starter columns were translated), the " (copy)" suffix of a duplicated page, and daily-note titles; dates in Trash and Version history follow the browser's language. The Arabic copy has not had a native-editor review.
- **Markdown import** creates flat, top-level pages (no folders) and does not read `$$` equations back; more than 50 files, or files over 1 MB, are rejected.
- **Search folding** does not yet cover hamza on waw/yeh (`ؤ`, `ئ`) or Persian letter variants, and `ة`/`ه` are deliberately treated as the same letter. The command-palette action list and tag suggestions still match with plain lower-casing.
- **Find and replace** does not search table cells, board cards or math blocks. Undoing a replace restores whole blocks, so text typed into one of them afterwards is lost with it, and `⌘Z` inside the find fields is the browser's own text undo. Matches are recomputed from all blocks on every change; this was not measured on pages with thousands of blocks.
- **Block text** is drawn as plain text until it is clicked, focused with the keyboard or reached with Enter / the arrow keys; only then does it become an editor. Until then it has no selection toolbar and cannot be pasted into. Not verified on a real iOS keyboard or with a screen reader.
- **Board view:** it groups by a Select property, so add that column in a table view first. A card dropped in another column takes the place page order gives it (use Move up / Move down afterwards), sorting is by property only, a choice can be added from the board but not renamed, reordered or deleted, empty columns cannot be hidden, and dragging with a finger on a real touch device has not been tried (the menu on every card works without dragging).
- **Calendar view:** it places pages by a Date property, so add that column in a table view first. A date is a plain local calendar date (no time of day or ranges, and only a month grid, not a week or day layout), a chip dragged to another month needs the month changed first or **Change date…** in its menu, the "+N more" list is moved with menus rather than by dragging, on a screen narrower than about 36 rem the month scrolls sideways inside its own box (so chips stay readable), and dragging with a finger on a real touch device has not been tried (the menu on every page works without dragging).
- **Gallery view:** a card is a link, so it is not dragged to reorder (order is page order or the view's sort); it shows up to three properties as text chips (a Select or Date value is written out, not coloured), and a cover only from the page's preset cover (custom covers are not built yet). The **word count** has no selection count and picks word boundaries by the interface language, not the language of the text. The **tab title** is not announced in a live region.
- **Multi-select and URL properties:** a multi-select takes its choices from the property's own list (a newly added one starts with the preset choices, as Select does) and a value that is no longer in the list is not shown; a table sorts and groups it by its first choice, and its filters and summaries are "contains", "is empty" and a count. A URL accepts only `http:` and `https:` (a bare `example.com` becomes `https://example.com`, at most 2048 characters); a cell shows the host only, and an international domain name appears in its ASCII (punycode) form. Board and gallery cards write both as text, not as chips. Choices have no colours and cannot be reordered by dragging. Checked in Chromium (production build) in English and Arabic, light and dark, with axe; not tried in Firefox or Safari, with a screen reader, or on a real phone.
- **Relation properties:** a relation links a page to other pages, picked from a dialog with search (title or alias, up to 100 pages, never the page itself). Each page shows as a chip that opens it; a page in the trash or deleted shows as "Page not available" and comes back when restored, and is removed from the list when it is deleted for good. A relation draws one edge per page, so the row shows in the target's backlinks and in the graph. A table sorts and groups it by its first page's title; a filter picks one page from the pages the column points at. Board and gallery cards write it as text. A relation is one-way: it does not add a matching column on the other page, there is no rollup yet (planned), and picking is limited to pages of this workspace. Checked in Chromium (production build) in English and Arabic, light and dark, with axe; not tried in Firefox or Safari, with a screen reader, or on a real phone.
- **Page embeds:** read-only, and not live: the source is read when the embed appears, so edits made on the source page show after the page is reopened. At most 200 blocks are drawn (a note says so), a long source is clipped with **Show more**, and images, files, videos, boards, databases and the table of contents inside an embed say they are shown on the original page only. A page embedded in a Markdown export is written as `![[Title]]` (the content is not copied), and a heading embed read back from Markdown becomes a whole-page embed. Not tried with a screen reader.
- **Table of contents block:** always levels 1 to 3 (no depth setting), for the whole page only, left out of Markdown files (the HTML export writes it as a list) and not shown in the read-only split pane. **Code blocks:** while line numbers are shown, long lines do not wrap (the code scrolls sideways), and the 14 added language chunks add about 50 KiB to the offline precache. **Table summaries** cover all rows on screen, not each group, and there is nothing for dates or for the Name column; formulas and rollups are not built.
- **Tabs and split view:** tabs hold only routes and are stored per browser profile (a second browser tab does not see changes until it reloads; at most 20 are kept), the close mark on a tab is pointer-only (use `Delete` or the palette's **Close tab**), and the second pane is read-only, reads its page once and shows a database block (and its views) as a placeholder. An editable second pane is not built.
- **Task dates** are plain local calendar dates (no time of day, no time zone). There are no reminders or recurring tasks yet, a due date is not in Markdown exports, and the Tasks page does not pick up edits made in another tab until it is reopened.
- **Color contrast** is not covered by the automated axe checks (jsdom has no styles); review it in a browser after design changes. A browser axe pass (WCAG 2.2, light and dark, Arabic) on every screen was clean at the last release, apart from the items below.
- **Small controls on a phone:** the task checkbox (14 px) and a few buttons in the property row measure under 24 × 24 px. The heading order of the "Meeting notes" template is set by the template itself, and the graph names nodes only on hover or zoom.
- **Home screen:** no "this week" strip, sections cannot be hidden or reordered, and a task is completed on its page. The content-security policy was tested in Chromium with the header applied to a preview server, not on a deployed host.
- **Browser coverage:** the end-to-end suite runs in Chromium only. Safari, Firefox and real phones are not covered by automated tests.
- **Bundle size:** the first screen downloads about 693 kB of JavaScript and CSS (185 kB with Brotli). The editor is lazy-loaded as two chunks, `Editor-*.js` and `tiptap-*.js` (Tiptap and ProseMirror, about 426 kB), and the browser fetches them when idle after the app has started. The Arabic dictionary, the command palette with its search library, the settings screen's backup validator (zod) and the HTML exporter (marked) are separate chunks too. `npm run build` does not print Vite's 500 kB warning.
- **Timing-sensitive test:** `e2e/headingLinks.e2e.ts` ("[[Page#Heading]] links to a heading...") checks a highlight that lasts a moment. It passes when run alone and fails now and then when several browsers run at once; the original build does the same.
- Print, service worker and install flows depend on browser behaviour and should be checked in a real browser after each release.

## 🗺️ Roadmap

- [x] Schema validation for backup import
- [x] Route-level code splitting and vendor chunks
- [x] Bundled Arabic web font
- [x] Split the editor chunk further (Tiptap)
- [x] One Tiptap editor per block is created only when the block is edited (500-block page: 520 editors → 0, open time 7.9 s → 2.1 s in Chromium)
- [x] Database views: filters, sort and grouping are saved, and one block can hold several named views, as a table or a board with sorting, placing cards by hand and new choices, or a calendar, or a gallery of cards
- [ ] Mermaid diagrams
- [x] Table-of-contents block; code block copy, line numbers, wrap and 23 languages; table summary row
- [x] Tabs and a read-only split view (an editable second pane is not built yet)
- [x] Every interface string moved into the English and Arabic dictionaries, with a guard test
- [x] Task due dates, priorities and overdue / today / upcoming views (reminders and recurring tasks are not built yet)
- [x] Find and replace in a page (table cells, board cards and math are not searched yet)
- [x] Home screen; a Content-Security-Policy; an accessibility audit pass (contrast, headings, RTL text direction)
- [x] Page aliases (not yet in Markdown front matter or as graph labels)
- [x] Page embeds, `![[Page]]` (read-only; images, files, boards and databases inside an embed are not drawn; an embed is not live)
- [ ] Translate API error messages, default content and date formats; native review of the Arabic copy
- [ ] Optional real backend behind the existing `src/api/` layer

## 📚 Documentation

| Document                                 | What it covers                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| [`docs/README.md`](docs/README.md)       | Documentation index and writing conventions                             |
| [`docs/skills.md`](docs/skills.md)       | Skills the project needs, plus the Claude Code skills, agents and hooks |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Release notes and known limitations                                     |
| [`CLAUDE.md`](CLAUDE.md)                 | Rules and commands for working on the code                              |

## 🤝 Contributing

1. Read `CLAUDE.md` and `.claude/rules/` for the conventions, and see [`docs/skills.md`](docs/skills.md) for the skills involved.
2. Put new UI inside the feature it belongs to, and write pure logic in `src/lib/` first.
3. Use named exports, the `@/` import alias and strict TypeScript, and avoid `any`.
4. Run all four quality gates before opening a pull request.

## 📄 License

No license file is included yet. Add one (for example MIT) before publishing the repository.

---

<div align="center">

Built with care using React, TypeScript and Tiptap.

</div>
