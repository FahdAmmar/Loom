---
paths:
  - "**/*.md"
  - ".claude/**/*.md"
---

# Markdown size limit

Every Markdown file in the project stays at **200 lines or fewer**: `CLAUDE.md`, the root `README.md`, everything in `docs/`, every `src/features/*/README.md`, and everything in `.claude/` (rules, features, agents) plus our own skills (`e2e`, `feature`, `fix-issue`, `plan-feature`, `review`, `ui-review`, `verify`). Aim for 40 to 150 lines. 200 is a ceiling, not a target.

`.claude/hooks/check-md-length.mjs` enforces it. It runs after every edit and reports when a governed file passes 200 lines. Run `node .claude/hooks/check-md-length.mjs --all` to scan the whole project.

## Not governed

Third-party skills: every other folder in `.claude/skills/` (`impeccable`, `hallmark`, `taste-skill`, the Emil Kowalski skills). They are vendored from upstream; do not edit them to shorten them. The list of governed skills lives in the hook (`OWN_SKILLS`); add a new skill of ours there.

## How to split

- Split by topic, never by line count alone: one concern per file, named for the concern.
- A long README becomes a short overview plus a `docs/` folder next to it, linked from the overview (see `src/features/editor/README.md`).
- The changelog is `docs/CHANGELOG.md` (newest entries) plus archives in `docs/changelog/`. When it passes about 180 lines, move the oldest entries into the next archive file in one batch and link it.
- Feature specs: past about 150 lines, a spec becomes a folder (`.claude/rules/features-workflow.md`).
- Rules: one concern per file, and a `paths:` list so the file loads only where it applies.
- Link instead of copying. If two files need the same fact, one links to the other.
- After touching a Markdown file, check it: `wc -l <file>`.
