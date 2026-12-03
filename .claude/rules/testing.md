---
paths:
  - "src/**/*.test.ts"
  - "src/**/*.test.tsx"
---

# Testing

Vitest + Testing Library, `jsdom` environment (`vite.config.ts` → `test.environment`). `src/test/setup.ts` mocks `api/_mockDb`'s `networkDelay` to resolve instantly, so tests don't wait out the simulated network latency — leave that mock alone, it's global.

- **Co-locate**: a test file lives next to what it tests (`src/lib/tree.ts` → `src/lib/tree.test.ts`), not in a separate `__tests__/` tree.
- **Test order**: pure functions in `src/lib/` and `src/api/` first — they're the cheapest to test and where most real bugs get caught (null-pinning in sorts, `structuredClone` requirements on nested data, sequential-vs-parallel async ordering have all surfaced here before). UI tests come after the logic underneath them is solid.
- **Fixtures**: use `src/test/fixtures.ts` (e.g. `makePage(...)`) instead of inlining object literals — extend the fixture file if a test needs a shape it doesn't yet provide.
- **Style**: `describe`/`it` from `vitest`, one behavior per `it`, and a comment on a test only when the _reason_ for a tricky case isn't obvious from its description (see `tree.test.ts` for the pattern).
- **Zustand stores**: test the store's actions and resulting state, not internal implementation — reset store state between tests rather than sharing state across `it` blocks.
- Every new bug fix gets a regression test in the same PR/turn as the fix, added _before_ you consider the fix done.

## Test layers

| Layer            | Where                              | Purpose                                                 |
| ---------------- | ---------------------------------- | ------------------------------------------------------- |
| Unit and store   | `src/**/*.test.ts`                 | Pure logic, stores, API layer                           |
| Component        | `src/**/*.test.tsx`                | Rendering and interaction with Testing Library          |
| Accessibility    | `src/test/a11y.test.tsx`           | axe-core on interactive components (`accessibility.md`) |
| i18n             | `src/i18n/*.test.ts`               | Key parity, no hardcoded strings (`i18n-rtl.md`)        |
| Security headers | `src/test/securityHeaders.test.ts` | CSP kept identical in both header files                 |
| End to end       | `e2e/*.e2e.ts`                     | Whole flows in Chromium (`e2e-testing.md`, `/e2e`)      |

Never weaken, skip or delete a test to get a green run. If a test is wrong, fix it and say why.
