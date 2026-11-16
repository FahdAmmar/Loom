# Loom

A local-first knowledge workspace that combines **Notion** (block editor, databases and their views, templates) with **Obsidian** (wikilinks, backlinks, graph, daily notes, Markdown). Client-side only: React 19, TypeScript strict, Vite, Tailwind v4, Zustand, Tiptap, d3-force, react-router. No real backend — `src/api/` is a mock REST layer over `localStorage`/IndexedDB, written with the exact async shape a real API would have.

<!-- Personal notes go in CLAUDE.local.md (gitignored), not here. -->

Documentation index: `docs/README.md`. Skills the project needs: `docs/skills.md`. Release notes: `docs/CHANGELOG.md`.

## The four project rules

1. **Small markdown files.** Every md file we write for planning and configuration (feature specs, rules, agents, our own skills) stays at 200 lines or fewer. Split by topic before a file grows; a hook warns on a breach. → `.claude/rules/md-size.md`
2. **Use the project's skills.** Skills in `.claude/skills/` are part of the workflow: plan with `/plan-feature`, build with `/feature`, review with `/review`, finish with `/verify`, and read the design skill that matches the task before touching UI. → `.claude/rules/skills-map.md`
3. **Frontend only, for now.** No server, database, accounts, secrets or `.env`. Persistence stays behind `src/api/`. A Notion or Obsidian feature that needs a server is not built. → `.claude/rules/frontend-only.md`
4. **Features are written to `.claude/features/` and deleted once built.** One file per feature; a large feature gets its own folder (`_overview.md` plus numbered parts). The folder listing is the backlog. Do not confuse it with `src/features/`, which holds code. → `.claude/rules/features-workflow.md`

## Commands

- `npm run dev` — start Vite dev server
- `npm run typecheck` — `tsc -b --noEmit`, must be zero errors
- `npm run lint` — oxlint, must be zero errors/warnings
- `npm run test` — Vitest, run once (`test:watch` for watch mode)
- `npm run build` — `tsc -b && vite build`, must complete cleanly
- `npm run test:e2e` — Playwright, Chromium only
- `npm run format` / `format:check` — Prettier (a hook formats every edited file)

## The four verification gates (non-negotiable)

Before calling any change done: **typecheck → lint → test → build**, in that order, all passing. Run `/verify` to execute all four. Never report a task finished on the strength of the code "looking right" — run the gates.

## Architecture — read before adding code

- **`src/api/` is the only layer allowed to touch persistence.** Functions are `async` and shaped like a real REST call even though they hit a local mock; the day a real backend exists, only these files change.
- **Derived data is never stored twice.** The page tree, backlinks and the graph layout are computed from flat state, never cached as a second copy.
- **State is split by who needs it.** One Zustand store per concern in `src/stores/`; purely local UI state stays in `useState`.
- **Feature-first structure.** Each `src/features/<name>/` owns its components and a `README.md` saying what is real and what is a placeholder. `src/components/` is only for things shared across features.
- **`src/lib/` is pure functions only** — no React, no store access. Test these first.

Full detail: `.claude/rules/architecture.md` and `.claude/rules/api-conventions.md`.

## Code style and testing

- TypeScript strict mode, no `any` without a comment. Named exports, `<Component>Props` interfaces, `@/` imports. Prettier owns formatting.
- Every user-visible string goes through `t()` with keys in **both** `src/i18n/en.ts` and `ar.ts`; use logical Tailwind utilities (`ms-*`, `pe-*`) so Arabic mirrors.
- Vitest and Testing Library, tests next to the code, fixtures from `src/test/fixtures.ts`.

Full detail: `.claude/rules/code-style.md` and `.claude/rules/testing.md`.

## Slash commands

`/plan-feature [idea]` (write a spec into `.claude/features/`), `/feature [name]` (build one, verify, record, delete its spec), `/review`, `/verify`, `/fix-issue [description]`. Each is defined in `.claude/skills/`.
