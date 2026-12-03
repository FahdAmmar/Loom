---
paths:
  - "src/i18n/**"
  - "src/**/*.tsx"
  - "public/theme-init.js"
  - "e2e/arabic.e2e.ts"
---

# Internationalization and RTL (English + Arabic)

Loom ships two interface languages. Arabic is a first-class language, not a translation afterthought.

## Strings

- Every user-visible string goes through `useT()` (components) or `translate(locale, key, params)` (non-React code).
  Never hardcode UI text in JSX, `aria-label`, `title`, `placeholder`, toasts or `document.title`.
- A new string needs a key in **both** `src/i18n/en.ts` and `src/i18n/ar.ts`. `en.ts` defines `MessageKey`;
  `ar.ts` must satisfy it, so a missing Arabic key fails `npm run typecheck`.
- Parameters use `{name}` placeholders. Never build sentences by concatenating translated fragments:
  word order differs in Arabic. Use one key with placeholders.
- Constants outside components (menus, block types) store a `MessageKey`, not a translated string.
- `src/i18n/hardcoded-allowlist.json` is empty on purpose. Do not add entries to silence
  `hardcodedStrings.test.ts`; translate the string instead.
- Arabic is a lazy chunk loaded by `loadLocale`. Do not import `ar.ts` statically.

## Direction

- The interface direction is a setting (`ltr` | `rtl`); the locale follows it via `localeFromDirection`.
  `public/theme-init.js` sets `dir` and `lang` on `<html>` before React mounts. Keep it dependency-free.
- Style with **logical** properties: `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`.
  Do not use `ml-*`, `mr-*`, `left-*`, `right-*`, `text-left`, `text-right` for layout.
- Icons that imply direction (chevrons, arrows, back/forward, undo/redo) must mirror in RTL. Pick the icon from the
  interface direction, as `CalendarMonthNav.tsx` and `UndoRedoButtons.tsx` do; do not hardcode left/right icons.
- User content has its own direction. Rendered blocks derive it per block (`src/lib/textDirection.ts`),
  so an Arabic block can sit in an English page. Never force one direction on page content.
- Numbers, dates and counts use `Intl` with the active locale, never hand-built formats.

## Verify

- `npm run test` runs `i18n.test.ts` (key parity) and `hardcodedStrings.test.ts`.
- A change to layout or text needs a visual check in both directions, and Arabic flows are covered by
  `e2e/arabic.e2e.ts` (use `useArabic(page)`).
