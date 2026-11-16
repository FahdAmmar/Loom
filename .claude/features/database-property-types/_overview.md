---
source: notion
size: L
depends-on: []
---

# Richer property types

## Goal

Database rows (pages) can hold more than text, number, date, select, multi-select, URL, relation and checkbox: rollup and formula are still to come, as in Notion. Properties stay ordinary page properties, so they also show in the page header.

## Parts, in build order

1. `03-rollup.md`: a computed value over a relation (count, sum, earliest date, ...).
2. `04-formula.md`: a computed value from other properties, with a small safe expression language.

## Decisions shared by all parts

- **Today** `PagePropertyType` is `"text" | "number" | "date" | "select" | "multiSelect" | "url" | "relation" | "checkbox"` and `PageProperty.value` is `string | number | boolean | string[] | null` (`src/types/entities.ts`; multi-select, URL and relation shipped first). Every reader of `value` already handles arrays: `src/lib/properties.ts` (`formatPropertyValue`, `isEmptyPropertyValue`), `src/features/database/tableUtils.ts`, `src/features/pages/components/PageProperties.tsx`, `src/api/pageProperties.ts` (`updatePropertyValue` validates by type) and `src/api/backupSchema.ts`. A relation stores page ids (`src/lib/relations.ts`: `readRelationIds`, `resolveRelation`, `withRelationTitles`, `relationTargetIds`), draws a `Link` edge per page (`Link.sourcePropertyId`, `syncPropertyLinks` in `src/api/links.ts`), and shows page titles through `usePageTitleOf` and `usePropertiesForSorting` in `src/features/database/relationHooks.ts`.
- **Computed values are never stored.** Rollup and formula are derived at render time from other properties (the architecture rule: derived data is never stored twice). The stored `PageProperty` only keeps the definition (`config`), and `value` is `null`.
- **Existing data keeps working.** Old properties have none of the new fields; new fields are optional, and the backup schema is a `looseObject`, so old backups still import.
- **Definitions are per row today.** `PageProperty` belongs to one page (`pageId`, `key`, `type`, `options`); a database column is the set of rows sharing a `key`. New types follow the same model (`addPropertyToPages` already adds a key to many pages at once). Do not introduce a separate column table in these parts.
- **Pure logic first.** Parsing, evaluation and formatting live in `src/lib/` with tests before any component.
- **Table, board, gallery and calendar** must at least display every new type read-only; editing is part by part.
- **Security.** The formula language never uses `eval` or `Function`; it is a hand-written parser and evaluator with a size and depth limit.

## Skills and agents

- Read before UI work: impeccable `shape` for the "Add property" type picker, then impeccable; emil `pick-ui-library` only if a combobox is truly needed (prefer the existing select UI).
- Review after each part: `/review`, `test-writer`, impeccable `audit`, `harden` for long option names and Arabic. Part 4 also `security-auditor`.

## Out of scope

- Person, files, created time, last edited time and status property types.
- A separate database entity and cross-database views.
