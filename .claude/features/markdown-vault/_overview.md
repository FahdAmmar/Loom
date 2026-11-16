---
source: obsidian
size: L
depends-on: []
---

# Vault interop: properties, folders and a real ZIP round trip

## Goal

A folder of Markdown files from Obsidian comes into Loom with its properties, aliases, tags and folder structure, and a Loom export goes back out the same way. "Your notes stay yours" becomes true in both directions.

## Why

Today the round trip is lossy (checked in the code):

- `pageToMarkdown` (`src/features/markdown/exportMarkdown.ts`) writes `# Title` and the body only. Page properties, aliases and tags are not exported.
- `importMarkdownFiles` (`src/api/markdownImport.ts`) creates flat root pages (`parentId: null`), reads no front matter, and rejects more than `MAX_IMPORT_FILES = 50` files or files over `MAX_IMPORT_FILE_BYTES = 1_000_000`.
- `workspaceToMarkdownZip` (`exportZip.ts`) writes one flat file per page, and there is no ZIP import: `MarkdownTransfer.tsx` accepts `.md,.markdown,.txt` only.
- The README lists "Page aliases (not yet in Markdown front matter...)" as a known gap.

This also reinforces the Notion side: a database row is a page, and its properties (`pageProperties`) become the front matter that Obsidian's Properties view reads.

## Parts, in build order

1. `01-frontmatter.md`: a safe front-matter reader and writer; properties, aliases and tags round-trip.
2. `02-folders-and-limits.md`: ZIP import and export with folders mapped to the page tree, and limits that fit a real vault.

## Decisions shared by all parts

- **Pure logic first.** Front-matter parsing and writing live in `src/lib/frontmatter.ts`, tested before any component. No `eval`, no `Function`, no YAML library that can construct objects; a hand-written reader of a small subset (scalars, `[a, b]` and `- a` lists, quoted strings, `true/false`, numbers, ISO dates).
- **Nothing is lost on a round trip.** A key or value the subset cannot represent (nested maps, anchors) is kept as a text property holding the original lines, and written back unchanged.
- **Hard limits.** Front matter over 16 KB, more than 100 keys or any line over 4 KB is ignored with a report entry, never a crash.
- **Still one write.** Imports stay a single storage write (`mockDb.write`), so a failed import leaves nothing behind, as `importMarkdownFiles` guarantees today.
- **Frontend only.** The browser reads the ZIP the user picks. No File System Access API in these parts (Chromium only); see the roadmap note below.

## Skills and agents

- Read before UI work: impeccable `shape` for the import report, then impeccable; emil `pick-ui-library` is not needed (no new dependency).
- Review after each part: `/review`, `test-writer`, `security-auditor` (untrusted Markdown, YAML and archive paths), impeccable `harden` (Arabic titles and keys, 2,000 files).

## Out of scope

- Live two-way sync with a folder on disk (needs the File System Access API; spec it separately once these parts ship), the Dataview-style queries, `.canvas` files.
