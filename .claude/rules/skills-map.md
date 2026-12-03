---
paths:
  - "src/**/*.tsx"
  - "src/**/*.css"
  - ".claude/features/**"
---

# Using the project's skills

Skills in `.claude/skills/` are part of the workflow, not extras. Use the one that matches the step you are on. Install and update notes: `docs/skills.md`.

**How to invoke.** Every skill sits directly in `.claude/skills/<name>/`, so each one is a slash command (`/verify`, `/impeccable critique`, `/animate`). Which ones Claude may start on its own is set in `skillOverrides` in `.claude/settings.json`: `hallmark` and `taste-skill` are manual only, and the lesser Emil skills show their name only.

**One design lead per task.** `impeccable` leads UI work. Emil Kowalski's skills add motion and polish and can run alongside it. Do not stack `hallmark` or `taste-skill` on top: their house rules conflict.

**Refine, don't replace.** Loom already has a visual language (tokens in `src/index.css`, components in `src/components/ui/`; see `design-system.md`). Design skills refine inside it. A redesign happens only when the user asks for one.

## Workflow

| Step              | Use                                         |
| ----------------- | ------------------------------------------- |
| Write the spec    | `/plan-feature`                             |
| Build it          | `/feature`                                  |
| Review the diff   | `/review` (runs the `code-reviewer` agent)  |
| Review a UI diff  | `/ui-review` (runs the `ui-reviewer` agent) |
| Fix a bug         | `/fix-issue`                                |
| Run browser tests | `/e2e [spec]`                               |
| Finish            | `/verify`                                   |

## Design work by task

| Task                                                               | Use                                                                            |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Plan the UX of a new surface before building it                    | impeccable `shape`                                                             |
| Build or change app UI (editor, database views, sidebar, settings) | impeccable, then `polish`                                                      |
| Empty states, first run, onboarding                                | impeccable `onboard`                                                           |
| Review a finished UI feature                                       | impeccable `critique` and `audit`                                              |
| Long titles, empty data, Arabic RTL, huge pages                    | impeccable `harden`; `break-ui`                                                |
| Small screens and installed-app (PWA) feel                         | impeccable `adapt`; `mobile-native`                                            |
| Add motion                                                         | `animate`; `choreograph` for sequences; `apple-design` and `gestures` for drag |
| Review or prune motion                                             | `review-animations`, `find-animation-opportunities`, `remove-animations`       |
| Dropped frames (editor, graph, drag)                               | `animation-performance`; impeccable `optimize`                                 |
| UI details and component feel                                      | `emil-design-eng`                                                              |
| Choose a frontend library, before `npm install`                    | `pick-ui-library`                                                              |
| Compare UI variants side by side                                   | `prototype`, only when asked                                                   |
| Landing, marketing or other public page                            | `hallmark` (new page) or `taste-skill`, only when asked or named               |

## Agents

- `code-reviewer` after every implementation (`/review`); `ui-reviewer` too when components, layout or CSS changed (`/ui-review`).
- `security-auditor` after touching Markdown import or export, pasted HTML, embeds, backups or `dangerouslySetInnerHTML`.
- `test-writer` for new logic in `src/lib/`, `src/stores/` and `src/api/`; `e2e-tester` for a new or changed user flow.

## Plugins and MCP

- `typescript-lsp` and `security-guidance` are Claude Code plugins, enabled in `.claude/settings.json` (`enabledPlugins`). Each person installs them once (`docs/skills.md`). The `security-auditor` agent is the baseline when they are not installed.
- MCP servers in `.mcp.json`: `context7` (current docs for React 19, Tailwind 4, Vite 8, Vitest 4, Tiptap 3, zod 4) and `playwright` (drive the running app). Look up an API in `context7` before relying on memory for these libraries.

## Not installed

Emil Kowalski's `animate-expo` (React Native), `write-swift` (Swift) and `ask-sonner` (Loom has its own toast).

## impeccable notes

- Setup runs `scripts/impeccable context`. The first run downloads a checksum-verified binary; tell the user. If it fails, the skill's own fallback is to read `PRODUCT.md` and `DESIGN.md` directly.
- Without `PRODUCT.md`, treat the work as a narrow refinement. Do not run `init` unasked; offer it afterwards.
- Its optional design hook is not enabled in this project.
