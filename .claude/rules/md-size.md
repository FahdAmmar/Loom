---
paths:
  - "**/*.md"
  - ".claude/**/*.md"
---

# Markdown size limit

Every md file we write for planning and configuration stays at **200 lines or fewer**: `CLAUDE.md`, `.claude/rules/`, `.claude/features/`, `.claude/agents/` and our own skills (`feature`, `plan-feature`, `fix-issue`, `review`, `verify`). Aim for 40 to 120 lines. 200 is a ceiling, not a target.

`.claude/hooks/check-md-length.sh` enforces it. It runs after every edit and warns when a governed file passes 200 lines. Run `.claude/hooks/check-md-length.sh --all` to scan every governed file.

## Not governed

- Vendored skills (`emil-kowalski`, `hallmark`, `impeccable`, `taste-skill`, `security-guidance`, `typescript-lsp`). Do not edit them to shorten them.
- Documentation: the root `README.md`, `docs/` and `src/features/*/README.md`. `docs/CHANGELOG.md` is append-only. Some of these are already over 200 lines; splitting them is a separate task, not a side effect of another one.

## How to split

- Split by topic, never by line count alone: one concern per file, named for the concern.
- Feature specs: past about 150 lines, a spec becomes a folder (`.claude/rules/features-workflow.md`).
- Rules: one concern per file, and a `paths:` list so the file loads only where it applies.
- Link instead of copying. If two files need the same fact, one links to the other.
- After touching a governed file, check it: `wc -l <file>`.
