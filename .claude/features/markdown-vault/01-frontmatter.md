---
source: obsidian
size: M
depends-on: []
---

# Part 1: front matter for properties, aliases and tags

## Goal

Exporting a page writes its properties, aliases and tags as YAML front matter; importing a file reads them back. Obsidian files keep their metadata when they enter Loom.

## Behavior

- Export (single page and ZIP) starts the file with:

  ```text
  ---
  aliases: [Short name, Other name]
  tags: [work, reading]
  status: In progress
  done: true
  ---
  ```

  A page with none of these gets no block at all, as today.

- Import reads the same block. `aliases` fills `Page.aliases` (limits `MAX_ALIASES`, `MAX_ALIAS_LENGTH` from `src/lib/aliases.ts`); `tags` creates or reuses tags; other keys become page properties typed by value (`true/false` checkbox, number, ISO date, anything else text). A `title` key sets the page title; otherwise the first `# Heading` rules as now (`extractTitleFromMarkdown`).
- Tags may be written `#tag` or `tag`; a leading `#` is dropped. Nested tags (`a/b`) import as the flat name `a/b` until nested tags exist.
- A file with broken front matter still imports its body; the import result lists "front matter ignored" with the file name.
- Import report (an existing toast or dialog in `MarkdownTransfer.tsx`): files imported, placeholders, ignored front matter.

## Implementation

- **Files:** new `src/lib/frontmatter.ts` (`parseFrontmatter(text) -> { data, body, issues }`, `serializeFrontmatter(data)`); `exportMarkdown.ts` (`pageToMarkdown` gains `properties`, `aliases`, `tags` in `MarkdownOptions`); `exportZip.ts` and `src/api/backup.ts` supply them from `WorkspaceExport` (`pageProperties`, `tags`, `pageTags` are already in it); `src/api/markdownImport.ts` (`importMarkdownFiles`) applies them inside its single write; `importMarkdown.ts` strips the block before `markdownToBlocks`.
- **Data:** no schema change. Use the existing `PageProperty` shape (`src/types/entities.ts`); a page's keys are unique per page. A list value becomes a multi-select property whose options are the distinct values of the list (`PagePropertyType` has `multiSelect`; values that are not among a property's options are not shown).
- **Safety:** quoted strings are the only place `:` and `#` are allowed unescaped; output is always quoted when it contains one of `:#[],"'` or leading `-`, so a title or value cannot inject a key.
- **Text:** `import.frontmatterIgnored`, `import.report` (English and Arabic).
- **Dependencies:** none.

## Tests

- Unit: `frontmatter.test.ts` (each supported form, quotes, Arabic keys and values, CRLF, BOM, `---` inside the body, over-limit input, injection attempts such as a value containing a newline and `evil: 1`).
- Round trip: export then import gives the same aliases, tags and properties.
- Component: the import report shows the ignored files.
- End-to-end: none.

## Acceptance criteria

- [ ] A page with two aliases, two tags and three properties exports to a file Obsidian shows in its Properties view.
- [ ] That same file imports back into an empty workspace with the same data.
- [ ] A file with malformed front matter imports its text and is reported.
- [ ] Existing exports without front matter import exactly as before.

## Out of scope

- Nested maps as typed properties, formulas, date-time values, `cssclasses`, `publish`.
