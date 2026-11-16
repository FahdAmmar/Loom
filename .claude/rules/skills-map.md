---
paths:
  - "src/**/*.tsx"
  - "src/**/*.css"
  - ".claude/features/**"
---

# Using the project's skills

Skills in `.claude/skills/` are part of the workflow, not extras. Use the one that matches the step you are on.

**How to invoke.** `/verify`, `/review`, `/fix-issue`, `/plan-feature` and `/feature` are slash commands. The design skills are vendored one folder deeper (`.claude/skills/<pack>/skills/<name>/SKILL.md`), so they may not show up as slash commands. Read the SKILL.md at the path given here and follow it; that works either way.

**One design lead per task.** `impeccable` leads UI work. Emil Kowalski's skills add motion and polish and can run alongside it. Do not stack `hallmark` or `taste-skill` on top: their house rules conflict.

**Refine, don't replace.** Loom already has a visual language (tokens in `src/index.css`, components in `src/components/ui/`). Design skills refine inside it. A redesign happens only when the user asks for one.

## Workflow

| Step            | Use                                        |
| --------------- | ------------------------------------------ |
| Write the spec  | `/plan-feature`                            |
| Build it        | `/feature`                                 |
| Review the diff | `/review` (runs the `code-reviewer` agent) |
| Fix a bug       | `/fix-issue`                               |
| Finish          | `/verify`                                  |

## Design work by task

impeccable: `.claude/skills/impeccable/skills/impeccable/SKILL.md`. Emil Kowalski: `.claude/skills/emil-kowalski/skills/<name>/SKILL.md`.

| Task                                                               | Use                                                                           |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Plan the UX of a new surface before building it                    | impeccable `shape`                                                            |
| Build or change app UI (editor, database views, sidebar, settings) | impeccable, then `polish`                                                     |
| Empty states, first run, onboarding                                | impeccable `onboard`                                                          |
| Review a finished UI feature                                       | impeccable `critique` and `audit`                                             |
| Long titles, empty data, Arabic RTL, huge pages                    | impeccable `harden`; emil `break-ui`                                          |
| Small screens and installed-app (PWA) feel                         | impeccable `adapt`; emil `mobile-native`                                      |
| Add motion                                                         | emil `animate`; `apple-design` for drag and gestures                          |
| Review or prune motion                                             | emil `review-animations`, `find-animation-opportunities`, `remove-animations` |
| Dropped frames (editor, graph, drag)                               | emil `animation-performance`; impeccable `optimize`                           |
| UI details and component feel                                      | emil `emil-design-eng`                                                        |
| Choose a frontend library, before `npm install`                    | emil `pick-ui-library`                                                        |
| Compare UI variants side by side                                   | emil `prototype`, only when asked                                             |
| Landing, marketing or other public page                            | `hallmark` (new page) or `taste-skill`, only when asked or named              |

## Agents

- `code-reviewer` after every implementation (`/review`).
- `security-auditor` after touching Markdown import or export, pasted HTML, embeds or `dangerouslySetInnerHTML`.
- `test-writer` for new logic in `src/lib/`, `src/stores/` and `src/api/`.

## Not applicable here

- emil `animate-expo` (React Native), `write-swift` (Swift) and `ask-sonner` (Loom has its own toast, not Sonner).
- `security-guidance` and `typescript-lsp` are Claude Code plugins, not skills. They do nothing unless installed with `/plugin`. The `security-auditor` agent is the baseline.

## impeccable notes

- Setup runs `scripts/impeccable context`. The first run downloads a checksum-verified binary; tell the user. If it fails, the skill's own fallback is to read `PRODUCT.md` and `DESIGN.md` directly.
- Without `PRODUCT.md`, treat the work as a narrow refinement. Do not run `init` unasked; offer it afterwards.
- Its `hooks/hooks.json` is not wired into `.claude/settings.json`, so its design hook does not run here.
