---
source: obsidian
size: M
depends-on: [markdown-vault/01-frontmatter.md]
---

# Part 2: folders and a real ZIP round trip

## Goal

Import a ZIP of a whole vault, folders included, and export the page tree as folders. A vault of a few thousand notes comes in without hitting the 50-file limit.

## Behavior

- **Import** accepts `.zip` next to `.md`. A folder becomes a page; the notes inside become its children, matching `Page.parentId`. `Projects/Plan.md` with a `Projects.md` file next to the folder attaches to that page; a folder with no matching note gets an empty page with the folder's name.
- `[[Note]]` and `[[Projects/Plan]]` both resolve; with duplicate titles the nearest folder wins, then the first by path, and the report lists the ambiguous links.
- **Export** writes the tree: a page with children is `Title.md` plus a `Title/` folder. Names stay unique and safe (`toSafeFileName`, `uniqueName` in `src/lib/fileName.ts`).
- Progress: a determinate bar for more than 100 files, cancelable; the app stays usable (work is split into batches that yield to the event loop).
- Report: pages created, folders created, links resolved, ambiguous, skipped (with the reason: too large, not Markdown, unsafe path).

## Implementation

- **Files:** `src/features/markdown/importZip.ts` (new, `fflate.unzipSync` with a `filter` that reads `originalSize` before inflating), `src/lib/vaultPaths.ts` (new, pure: normalize paths, build the folder tree, resolve links), `src/api/markdownImport.ts` (`importMarkdownFiles` accepts `{ path, text }` and a parent id per file; keeps the single write), `src/features/markdown/exportZip.ts` (tree layout), `src/features/settings/components/MarkdownTransfer.tsx` (accept `.zip`, report, progress).
- **Limits:** replace `MAX_IMPORT_FILES = 50` with a per-archive cap (2,000 files), keep `MAX_IMPORT_FILE_BYTES`, and add a total uncompressed cap (100 MB) and a per-entry ratio check against decompression bombs. All as named constants.
- **Paths:** reject entries with `..`, a leading `/` or a drive letter, and ignore `.obsidian/`, `.git/`, `__MACOSX/` and hidden files. Normalize Unicode (NFC) so Arabic names match.
- **Data:** none new. `Page.order` follows file order inside a folder.
- **State:** progress is local `useState` in `MarkdownTransfer.tsx`.
- **Text:** `import.zip`, `import.progress`, `import.ambiguous`, `import.skipped` in English and Arabic.
- **Dependencies:** none.

## Skills and agents

- Read before UI work: impeccable `shape` for the report, then impeccable and `polish`; emil `animation-performance` for the progress bar; impeccable `adapt` for the phone layout.
- Review after: `/review`, `test-writer` (`vaultPaths.ts`), `security-auditor` (archive paths, bombs), impeccable `harden` (deep trees, 2,000 files, Arabic names).

## Tests

- Unit: `vaultPaths.test.ts` (tree building, duplicate names, traversal, Unicode, ignore rules, link resolution).
- API: a 300-file archive imports in one write; a failure midway writes nothing; a bomb is rejected before inflating.
- End-to-end: import a small vault ZIP, see the tree in the sidebar, export, re-import, same tree.

## Acceptance criteria

- [ ] A vault with three folder levels imports with the same hierarchy in the sidebar.
- [ ] A 2,000-note ZIP imports without freezing the tab, with progress and a report.
- [ ] Export then import yields the same tree, titles, links, properties and tags.
- [ ] A hostile archive imports nothing unsafe and says why.

## Out of scope

- Writing back to a folder on disk, `.canvas` files, Obsidian plugin data, attachments (see `storage-attachments/03-attachments-in-export.md`).
