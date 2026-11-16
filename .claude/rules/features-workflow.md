---
paths:
  - ".claude/features/**"
---

# Feature specs

`.claude/features/` holds the specs of features that are **not built yet**. The folder listing is the backlog, so there is no index file to keep in sync. It is not `src/features/`, which holds the code of features that exist.

## Lifecycle

1. **Write** the spec in `.claude/features/` (`/plan-feature`).
2. **Build** it (`/feature <name>`): logic and tests first, then UI.
3. **Verify**: review the diff, then run the four gates (`/verify`).
4. **Record** the result in the feature's `src/features/<area>/README.md` (what is real, what is a placeholder) and in `docs/CHANGELOG.md` (what changed, which limitations remain).
5. **Delete** the spec. A feature is not done until its spec is gone. Git history keeps the old text.

Work that is only partly done is not deleted: trim the spec to what remains.

## One file or a folder

- **Small** (about 150 lines or fewer, one deliverable): one file, `<area>-<name>.md`.
- **Large** (more than that, or several deliverables that can ship separately): a folder `<area>-<name>/` with:

  ```text
  _overview.md      goal, order of the parts, decisions shared by all parts
  01-<part>.md      one shippable deliverable per file
  02-<part>.md
  ```

- Build the parts in order. Each part gets its own review and its own gates.
- When a part is built, delete its file and remove its line from `_overview.md`. When the last part is gone, delete `_overview.md` and the folder.
- Every file stays at 200 lines or fewer (`.claude/rules/md-size.md`). If a part grows past that, split the part.

## Naming and format

- Lowercase kebab-case, starting with the area: `editor-callout-block.md`, `database-formulas/`. Areas match the folders of `src/features/` (editor, database, graph, pages, workspace, search, markdown, templates, settings) or name a new one.
- Files starting with `_` are not features (`_template.md`, `_overview.md`).
- Start from `_template.md`. Write in English.
- Name real files, types and functions that you checked in the code. Use short snippets and signatures, not full implementations.
- Every spec carries `source: notion | obsidian | both` (`.claude/rules/product-vision.md`) and a "Skills and agents" section (`.claude/rules/skills-map.md`).
- One feature per file or folder. No "misc" or "ideas" files.
