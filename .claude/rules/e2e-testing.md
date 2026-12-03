---
paths:
  - "e2e/**"
  - "playwright.config.ts"
---

# End-to-end tests (Playwright)

Unit tests (Vitest + Testing Library) cover logic and components. e2e covers whole user flows in a real
browser against the **production build**.

## How they run

- `npm run test:e2e` builds the app and serves it with `vite preview` on port 4173 (see `playwright.config.ts`),
  then runs Chromium only. `CI=1` adds retries and the no-sandbox flags.
- A browser can be pointed at an existing install with `PLAYWRIGHT_CHROMIUM_PATH`.
- Each test starts with an empty browser context, so the app seeds its demo workspace on first load.

## Writing a spec

- File name `e2e/<topic>.e2e.ts`, one topic per file, tests named as user behaviour
  ("adds a gallery view and keeps it after a reload").
- Start with `openApp(page, path)`; it dismisses the first-visit tour. Reuse the helpers in `e2e/helpers.ts`
  (`openPage`, `openLongPage`, `blockTexts`, `useArabic`, `insertBlockAfterFirst`, `expectNoAxeViolations`)
  and add a new helper there only when two specs need it.
- Locate by role, label or visible text (`getByRole`, `getByLabel`). Avoid CSS and nth-child selectors.
  Remember static blocks are not editable until focused: do not look for a contenteditable on an unfocused block.
- Never use `waitForTimeout`. Wait on a condition: `expect(locator).toBeVisible()`, `expect.poll`,
  or a response/navigation. A fixed sleep is a flaky test waiting to happen.
- Assert persistence by reloading the page, since data lives in IndexedDB.
- A flow that touches the UI should also run `expectNoAxeViolations(page)`, and an Arabic variant when the
  layout or text direction matters.
- Do not weaken, skip or `test.fixme` a failing test to get green. Fix the product or the test, and say which.

## Run

- Whole suite: `/e2e`. One file: `/e2e e2e/board.e2e.ts`. Debug a failure with `npx playwright show-trace`.
