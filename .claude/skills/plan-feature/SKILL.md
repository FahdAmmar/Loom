---
name: plan-feature
description: Write a Loom feature spec into .claude/features/ (one file, or a folder when it is large) from the template. Use before building anything new.
disable-model-invocation: true
argument-hint: [feature idea, Notion or Obsidian capability, or area]
---

Write a feature spec for: $ARGUMENTS

1. Read `.claude/rules/features-workflow.md`, `.claude/rules/product-vision.md`, `.claude/rules/frontend-only.md` and `.claude/rules/skills-map.md`.
2. Check that it is not already built or already specced: README Roadmap and Known Limitations, `docs/CHANGELOG.md`, `src/features/*/README.md`, and the listing of `.claude/features/`.
3. If it needs a server, stop and apply `.claude/rules/frontend-only.md` (a local-first version, or tell the user).
4. Inspect the real code it touches (search first, then read the relevant files) so that every path, type and function named in the spec exists.
5. Copy `.claude/features/_template.md` to `.claude/features/<area>-<name>.md` and fill it in. If it would pass about 150 lines, or has deliverables that can ship separately, make a folder instead: `_overview.md` plus numbered part files.
6. Fill "Skills and agents" from `.claude/rules/skills-map.md`.
7. Check the size with `wc -l`: every file at 200 lines or fewer.
8. Report the file path or paths, a one-line summary and any open questions. Do not implement anything.
