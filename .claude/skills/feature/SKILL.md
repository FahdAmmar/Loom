---
name: feature
description: Implement one feature from .claude/features/, verify it, record it, then delete its spec. Use when asked to build or continue a feature.
disable-model-invocation: true
argument-hint: [feature file or folder name; empty lists what is pending]
---

Implement the feature: $ARGUMENTS

With no argument, list `.claude/features/` (skip files starting with `_`), one line per feature with its size and source, ask which one to build, and stop.

1. Read the spec in full. For a folder, read `_overview.md`, then the first remaining part. Read `.claude/rules/frontend-only.md`.
2. Check `depends-on`. If a dependency is still in `.claude/features/`, build it first or tell the user.
3. Inspect the code the spec touches. Reuse existing components, `src/lib/` helpers and stores. Make the smallest correct change.
4. Before the first UI edit, read the skills listed in the spec's "Skills and agents" section (`.claude/rules/skills-map.md`).
5. Implement: logic first (`src/lib/`, `src/api/`, stores) with tests, then UI. Strings go through `t()` with keys in both `en.ts` and `ar.ts`. If the feature needs a new `src/features/<area>/`, create `components/` and a `README.md`.
6. Review with the `code-reviewer` agent (`/review`). Add `security-auditor` when HTML, Markdown, embeds or import are involved, and `test-writer` for new logic. Fix every Critical and Warning.
7. Run `/verify` (typecheck, lint, test, build). Run `npm run test:e2e` only when the spec names an end-to-end flow.
8. Record the result: update `src/features/<area>/README.md`, add an entry to `docs/CHANGELOG.md` (what changed, which limitations remain), and update the README Roadmap or Known Limitations if they are affected.
9. Delete the spec only after steps 6 to 8 pass. For a folder, delete the finished part and its line in `_overview.md`; delete the whole folder when no part is left.
10. Report what was built, the real result of each gate, what was deleted and which feature is next.

If a gate fails or the feature is only partly built, do not delete the spec. Trim it to the work that remains.
