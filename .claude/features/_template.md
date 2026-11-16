---
source: notion | obsidian | both
size: S | M | L
depends-on: []
---

# Feature name

## Goal

One or two sentences: what the user can do afterwards that they cannot do now.

## Behavior

- What the user sees and does, step by step.
- States: empty, loading, error, very long content.
- Keyboard use, phone layout, Arabic (RTL), dark mode.

## Implementation

- **Files:** real paths to create or change.
- **Data:** type changes in `src/types/entities.ts`, `src/api/` functions, the backup schema (`src/api/backupSchema.ts`), and how data that is already stored keeps working.
- **State:** which store, or local `useState`, and why.
- **Text:** i18n keys to add in `src/i18n/en.ts` and `src/i18n/ar.ts`.
- **Dependencies:** none, or the package and why nothing existing is enough.

## Skills and agents

- Read before UI work: the skills this feature needs, from `.claude/rules/skills-map.md`.
- Review after: the review skills and agents that apply.

## Tests

- Unit: pure logic in `src/lib/`, `src/api/` and stores.
- Component: what to render and what to assert.
- End-to-end: the Playwright flow in `e2e/`, or "none".

## Acceptance criteria

- [ ] One observable result per line.

## Out of scope

- What this spec deliberately leaves out.
