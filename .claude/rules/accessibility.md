---
paths:
  - "src/**/*.tsx"
  - "src/test/**"
  - "e2e/**"
---

# Accessibility

Target: WCAG 2.2 AA. `oxlint` runs the jsx-a11y rules as errors, and axe-core runs in unit and e2e tests.

## Rules

- Interactive elements are real `button`, `a`, `input`, `select`. No `div onClick`. Every control has an
  accessible name; icon-only buttons need `aria-label` (translated via `useT`).
- Everything works by keyboard alone: visible `:focus-visible` ring (keep the token, never `outline-none`
  without a replacement), logical tab order, `Escape` closes overlays, focus returns to the trigger.
- Dialogs and menus use the primitives in `src/components/ui/` (`dialog.tsx`, `dropdown-menu.tsx`,
  `confirm-dialog.tsx`) so focus trapping and ARIA stay consistent. Do not hand-roll overlays.
- Drag and drop (`@dnd-kit`) must keep its keyboard sensor and announcements; never ship a pointer-only action.
- Colour is never the only signal (status, selection, errors also need text, icon or shape).
  Use theme tokens; they are tuned for contrast in light and dark. Check contrast when adding a colour.
- Motion respects `prefers-reduced-motion`. New animations must be covered by the existing reduced-motion
  handling in `src/index.css` or add their own `motion-reduce:` variant.
- Touch targets are at least 24x24 CSS px (prefer 40px for primary actions on mobile).
- Live feedback (toasts, save status) uses `role="status"` or `aria-live="polite"`.

## Verify

- New interactive component: add a render to `src/test/a11y.test.tsx` and call `expectNoA11yViolations`.
- New screen or flow: call `expectNoAxeViolations(page)` from `e2e/helpers.ts` in its e2e spec.
- axe cannot judge everything. For UI work also run `/ui-review` (keyboard, focus, RTL, reduced motion).
