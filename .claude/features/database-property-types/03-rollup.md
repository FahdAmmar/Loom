---
source: notion
size: M
depends-on: []
---

# Part 3: rollup property

## Goal

Show a summary of a property across the pages a relation points at (for example, "number of open tasks" or "latest due date" on a project row).

## Behavior

- New type **Rollup**, read-only. Setup asks three things: the relation property, the property to read from the related pages, and the calculation.
- Calculations by source type: any type: count, count of values, percent empty; number: sum, average, min, max; date: earliest, latest; checkbox: percent checked, count checked.
- The result is recomputed whenever a related page or the relation changes; it is never stored.
- Empty relation shows an em dash, not 0, except for counts. A source property that does not exist on a related page counts as empty.
- Table, board and gallery show the formatted result; sorting and "is empty" filtering work on it. Not editable in the page header (shown as a read-only row).
- Keyboard and RTL: nothing special beyond the setup dialog's standard controls.

## Implementation

- **Relation (already built):** read a row's related pages with `readRelationIds` and `resolveRelation` (`src/lib/relations.ts`; a page in the trash or gone comes back in `missingIds` and counts as absent), and their properties with `getPropertiesForPage` or the properties the view already holds.
- **Data:** `PagePropertyType` gains `"rollup"`; `PageProperty` gains optional `config?: { relationKey: string; sourceKey: string; calculation: RollupCalculation }`. The stored `value` is `null`.
- **Logic first:** `src/lib/rollup.ts`: `RollupCalculation` union, `calculationsForType(type)`, `computeRollup(values, calculation)`, `formatRollup(result, calculation, locale)`. Reuse number formatting from `formatAggregate` and the aggregate code in `src/features/database/tableUtils.ts` where it fits. Pure and tested first.
- **Wiring:** `src/features/database/` gets `useComputedProperties(pages, properties)` that returns computed values per page for a view, so table, board and gallery read computed and stored values the same way.
- **UI:** `RollupSetupDialog.tsx` in `src/features/database/components/`; read-only cell in the existing renderers.
- **Text:** `property.rollup`, `rollup.relation`, `rollup.source`, `rollup.calculation`, one key per calculation.
- **Dependencies:** none.

## Tests

- Unit: every calculation with empty, mixed and missing values; percent rounding; dates.
- Component: setup dialog validation (relation must exist), table cell updates when a related page changes.
- End-to-end: none.

## Acceptance criteria

- [ ] A project row with three related tasks shows the number of unchecked tasks.
- [ ] Changing a task updates the rollup without a reload.
- [ ] Deleting the relation property makes the rollup show "Relation removed" instead of throwing.
- [ ] Rollups survive backup export and import.

## Out of scope

- Rollups over rollups, and custom calculations (use a formula).
