---
source: both
size: M
depends-on: [storage-attachments/02-attachment-ui.md]
---

# Part 3: attachments in backup and Markdown export

## Goal

A backup or an export keeps every image and file, and an exported ZIP opens in Obsidian with its pictures in place.

## Behavior

- **JSON backup** includes attachments, so restoring on another device brings the pictures back.
- **Markdown ZIP** gets an `attachments/` folder. An image block is written as `![alt](attachments/<name>)`, a file block as `[name](attachments/<name>)`. Names are unique and safe.
- **Import** of Markdown reads `![](path)` and `![[image.png]]` when the file is in the same ZIP and creates the attachment. A missing file becomes a normal text link and the import report says how many were not found.
- A size warning appears before a backup that would be larger than about 200 MB.

## Implementation

- **Files:** `src/api/backup.ts` (`WorkspaceExport` gets `attachments`; `exportWorkspace`, `importWorkspace`), `src/api/backupSchema.ts` (a loose `attachment` object: id, name, type, size and `data` as base64), `src/features/markdown/exportZip.ts` (`workspaceToMarkdownZip` writes the folder), `src/features/markdown/exportMarkdown.ts` (image and file blocks), `src/features/markdown/importMarkdown.ts` and `src/api/markdownImport.ts` (read local files from the archive).
- **Data:** `formatVersion` in `WorkspaceExport` is bumped; an old backup without `attachments` still imports. Base64 inside the JSON is the portable form; the in-app store stays binary.
- **Limits:** a total size limit on import (the current `MAX_IMPORT_FILES = 50` and `MAX_IMPORT_FILE_BYTES = 1_000_000` in `markdownImport.ts` are reviewed together with `markdown-vault/02-folders-and-limits.md`). Reject paths that contain `..` or an absolute path (path traversal in an archive).
- **Text:** `export.attachmentsWarning`, `import.attachmentsMissing`.
- **Dependencies:** none (`fflate` already reads and writes ZIP).

## Skills and agents

- Read before UI work: impeccable `clarify` for the warning and report wording.
- Review after: `/review`, `test-writer`, `security-auditor` (ZIP paths, file names, MIME types, size bombs).

## Tests

- Unit: export writes unique names; import resolves relative paths, `![[x.png]]`, rejects `../x` and a decompression bomb.
- API: backup round trip with attachments; an old backup without them.
- End-to-end: export a page with an image, import the ZIP into an empty workspace, image shown.

## Acceptance criteria

- [ ] Backup then restore on a clean profile shows every image and file.
- [ ] The ZIP opens in Obsidian with working images.
- [ ] A hostile ZIP with `../../x` entries imports nothing outside the workspace and reports it.

## Out of scope

- Streaming huge archives; export of attachments one by one.
