# Frontend only

Loom is a client-side app for now. Do not build, scaffold or plan a backend, even when a Notion or Obsidian feature seems to call for one.

## Allowed

- Everything under `src/`, `e2e/`, `public/`, `docs/` and the build configuration.
- New persisted data, only through a new or extended `src/api/<entity>.ts` module (mock over IndexedDB). This keeps the seam where a real backend would plug in later.
- Frontend dependencies, only when an existing dependency or a few lines of code cannot do the job. Before adding one: read `.claude/skills/emil-kowalski/skills/pick-ui-library/SKILL.md`, check that the package is maintained, runs in the browser and has no `postinstall` script, then run `npm audit`. Ask the user before a major upgrade.

## Not allowed until the user lifts this rule

- Servers, serverless functions, databases, ORMs, server-side rendering, accounts, login, sessions.
- API keys, tokens, secrets and `.env` files (reading them is already denied in `.claude/settings.json`).
- New network calls from app code. Loom is offline-first (a PWA), so ask the user first.

## A feature needs a server

Examples: sync between devices, share links, real-time collaboration, comments between people, server-side AI, publishing.

1. Do not implement it, and do not write a feature file for the server part.
2. If a useful local-first version exists (export, manual backup, local-only), spec and build only that version.
3. Otherwise tell the user in one sentence that it is out of scope for now.

## Keep the seam

Write new code as if the backend existed: async functions in `src/api/`, `ApiError` on failure, and no storage calls anywhere else. Details: `.claude/rules/api-conventions.md`.
