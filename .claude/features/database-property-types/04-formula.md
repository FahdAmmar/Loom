---
source: notion
size: L
depends-on: []
---

# Part 4: formula property

## Goal

A property whose value is calculated from the other properties of the same row, for example `prop("Price") * prop("Qty")` or `if(prop("Done"), "Shipped", "Open")`.

## Behavior

- New type **Formula**, read-only in cells. Setup is a dialog with a one-line input, a live preview on the first row, and an error message with the position of the mistake.
- Language (small on purpose): numbers, strings in double quotes, `true` and `false`; operators `+ - * / %`, comparison, `and`, `or`, `not`; `prop("Name")`; functions `if`, `round`, `min`, `max`, `abs`, `concat`, `length`, `contains`, `empty`, `now`, `dateDiff(a, b, "days")`, `format`.
- Types are checked while evaluating: a mismatch gives an empty result with the reason in a tooltip, never an exception.
- A formula that refers to itself or forms a cycle with another formula shows "Circular reference".
- Results are not stored; they follow the same computed path as rollups. Sorting, filtering by "is empty" and the number aggregates work on a numeric result.
- Table, board and gallery show the result; the page header shows it as a read-only row.

## Implementation

- **Data:** `PagePropertyType` gains `"formula"`; `PageProperty.config` (added in part 3, or here if part 3 is not built yet) carries `{ expression: string }`. Expression length limit: 500 characters; at most 200 evaluation nodes.
- **Logic first:** `src/lib/formula/` with `tokenize.ts`, `parse.ts`, `evaluate.ts`, `functions.ts`, each pure and tested. A recursive-descent parser builds an AST; the evaluator walks it with a node counter. No `eval`, no `Function`, no dynamic property access on user input.
- **Wiring:** the same `useComputedProperties` hook as part 3 (build it in whichever part comes first).
- **UI:** `FormulaDialog.tsx` in `src/features/database/components/`; error display reuses the form field error style.
- **Text:** `property.formula`, `formula.placeholder`, `formula.preview`, `formula.error.*`, `formula.circular`.
- **Dependencies:** none (do not add an expression library; the safe subset above is small).

## Skills and agents

- Read before UI work: impeccable `shape` for the dialog, then impeccable.
- Review after: `/review`, `security-auditor` (user-written expressions), `test-writer`, impeccable `harden`.

## Tests

- Unit: tokenizer and parser (precedence, errors with positions), every function, type mismatches, cycles, limits (long input, deep nesting, huge numbers), Arabic digits in strings.
- Component: dialog preview and error states; table cell shows the result and updates when a referenced property changes.
- End-to-end: none.

## Acceptance criteria

- [ ] `prop("Price") * prop("Qty")` shows the product and updates when either property changes.
- [ ] A syntax error shows a message with a position and saves nothing.
- [ ] `prop("A")` where A is itself the formula shows "Circular reference".
- [ ] An expression over the limits is rejected without freezing the page.
- [ ] Formulas survive backup export and import.

## Out of scope

- Lists, regular expressions, user-defined functions, formulas over other pages (use a rollup).
