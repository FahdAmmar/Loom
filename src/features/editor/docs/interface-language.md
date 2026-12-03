# Interface language

Part of the [editor feature](../README.md).

## Interface language

All text the editor shows — toolbar and menu labels, `aria-label`s, placeholders, toasts — comes from
`src/i18n` through `useT()`. Data defined outside components stores a dictionary key, not text:
`SlashCommandDef.labelKey` is a `MessageKey`, and the table toolbar's actions are keys too, translated
where they render.

- **Slash menu search** (`filterSlashCommands`): the visible name is matched in the interface language with
  the shared Arabic-aware normaliser, so `/جدول` finds the table block. The English `keywords` stay as
  aliases, so `/h1` and `/todo` work in Arabic as well. Keywords are deliberately not translated.
- **Table toolbar in RTL**: the table mirrors, so the two arrows that point along a row flip with it
  (`mirrorInRtl`) and the Arabic labels say "before" / "after" the column instead of "left" / "right".
- **Starter content follows the language when it is created:** `SlashCommandDef.emptyContent(t)` receives
  the translate function, so a board inserted from the slash menu gets "To Do / Doing / Done" or the Arabic
  names, and a column added with the board's `+` button is called "New column" / "عمود جديد". The text is
  then stored like any user text: it does not change when the language is switched later, and boards
  created before this change keep their English titles.
- **Placeholders:** the empty-paragraph hint, the heading, quote and callout placeholders, and the name
  announced for an empty block ("Block content") are dictionary keys (`TextBlockView`'s `PLACEHOLDERS`
  holds keys, not text).
- `src/i18n/hardcodedStrings.test.ts` fails when English text is hard-coded in JSX, in `toast()`, in a
  `label:` / `placeholder:` / `aria-label:` property or in a constant named like `PLACEHOLDERS`; see
  `docs/CHANGELOG.md` for the rules.
