---
paths:
  - "vite.config.ts"
  - "src/features/editor/**"
  - "src/features/graph/**"
  - "src/stores/**"
  - "src/lib/**"
---

# Performance

Loom must stay fast on long pages (thousands of blocks) and on mid-range phones, offline.

## Bundle

- Vendor code is split in `vite.config.ts` (`react`, `radix`, `dnd`, `tiptap`, ...) and routes are lazy.
  A heavy dependency (editor, graph, math, highlighting) loads on demand, never in the entry chunk.
- Before adding a dependency, check its size and whether the platform or an existing library already does it.
  After adding one, compare the `npm run build` chunk sizes and the PWA precache total with before.
- The service worker precaches the build output. Do not add large assets (fonts, images) without a reason;
  KaTeX ships woff2 only (`loom:katex-woff2-only`).

## Runtime

- Static blocks render as plain HTML; the rich editor mounts only for the block being edited.
  Keep it that way: do not mount an editor per block.
- Long lists stay cheap: stable keys, no work per block per keystroke, derived data memoised
  (`useMemo` only for measured cost) and computed in `src/lib/` as pure functions.
- Store selectors are narrow (select the field, not the whole store) so a change does not re-render the page.
- Editing is debounced before it is saved (`src/stores/useEditorStore.ts`) and storage writes are coalesced
  (`src/api/_mockDb.ts`). Do not write to IndexedDB on every keystroke.
- Animate `transform` and `opacity` only; never animate layout properties on large lists.

## Measure, do not guess

- Optimise only with a measurement (React Profiler, Chrome Performance panel, or a timing in a test).
  Report the number before and after. `e2e/longPage.e2e.ts` guards the long-page case.
