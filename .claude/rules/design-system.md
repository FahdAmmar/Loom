---
paths:
  - "src/**/*.tsx"
  - "src/**/*.css"
---

# Design system and UI conventions

Loom is a calm, document-first workspace. UI should feel quiet and precise, never decorative.

## Tokens and styling

- Colours, radii, shadows and fonts come from the theme tokens in `src/index.css` (Tailwind v4 `@theme`).
  Use the semantic utilities (`bg-background`, `text-foreground`, `border-border`, `text-muted-foreground`, ...).
  No raw hex, `rgb()` or arbitrary colour values in components.
- Dark mode is the `.dark` class set by `public/theme-init.js`. Every new surface must look right in light and dark.
- The accent is switchable (`data-accent`: mint, violet, rose). Use the accent token, not a fixed colour.
- Compose class names with the existing `cn` helper in `src/lib/utils.ts`. Variants use `cva`
  (see `src/components/ui/button-variants.ts`).
- Layout uses logical properties (see `i18n-rtl.md`). Icons come from `lucide-react` only.

## Components

- Reuse `src/components/ui/` (`button`, `dialog`, `dropdown-menu`, `confirm-dialog`, `toast`) before writing a new one.
  A new shared primitive goes there, builds on Radix when it needs behaviour, and gets a unit test.
- Feature-specific UI stays in its `src/features/<feature>/` folder. Do not promote it to `components/ui`
  until a second feature needs it.
- Every screen designs all states: empty, loading, error, long text, and Arabic text.

## Motion and polish

- Motion explains a change; it never decorates. Keep durations short (about 150-250 ms) and animate
  `transform` and `opacity` only. Respect reduced motion (see `accessibility.md`).
- For design judgement use the `impeccable` skill (see `skills-map.md`). Do not stack several design leads.
- Before adding any UI library, run `/pick-ui-library`. Prefer what is already installed.
