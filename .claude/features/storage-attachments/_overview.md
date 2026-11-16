---
source: both
size: L
depends-on: []
---

# Attachments outside the database blob

## Goal

Images and files no longer live as base64 data URIs inside block content. Saving a page stops rewriting every picture in the workspace, and the 1.5 MB upload cap can be raised.

## Why (measured, not assumed)

- `src/api/_mockDb.ts` persists the **whole** database under one key (`IDB_KEY = "loom-db-v1"`) through `commit()` -> `idbCommitIfRevision`. Every autosave (600 ms debounce) structured-clones and rewrites all of it.
- Images and files are data URIs inside `Block.content.url` (`ImageBlockView.tsx`, `FileBlockView.tsx`, `readFileAsDataUrl` in `src/features/editor/uploads.ts`).
- Synthetic benchmark (Node 22, 2 CPUs, `structuredClone` of one database, text blocks of ~170 characters): 2,000 pages x 30 blocks, no images, about 15 MB, about 80 ms. 200 pages plus 40 images of 1 MB, about 40 MB, about 47 ms. 1,000 pages plus 100 images, about 103 MB, about 137 ms. The clone is only the synchronous part; the same bytes are then written to disk on every save. Text alone is fine; images are what grows the blob. Re-measure in a real browser in part 1 before choosing limits.

## Parts, in build order

1. `01-attachment-store.md`: a blob store behind `src/api/`, plus a migration of existing data URIs. Nothing visible changes.
2. `02-attachment-ui.md`: images and files read from the store, upload cap raised, storage figures shown.
3. `03-attachments-in-export.md`: JSON backup and Markdown ZIP carry the attachments.

## Decisions shared by all parts

- **Same IndexedDB, same transaction.** Attachments are stored as `Blob` values (IndexedDB clones them natively) under keys `loom-att:<id>` in the existing `kv` store. They are written in the same `idbCommitIfRevision` call as the database, so the revision guard and the two-tab protection (`tabSync`) apply unchanged.
- **Content points, it does not contain.** A block keeps `content.attachmentId`. `content.url` stays readable for old data and for external URLs; nothing is removed in a way that breaks a restored old backup.
- **No orphans.** An attachment with no block pointing at it is deleted when the block, the page or the trash entry that held it goes (`emptyTrash`, `permanentlyDeletePage` in `src/api/pages.ts`); page versions (`api/pageVersions.ts`) copy only the id.
- **Only `src/api/` touches storage.** A new `src/api/attachments.ts`; components never see IndexedDB.
- **Object URLs are released.** Every `URL.createObjectURL` is revoked on unmount.

## Skills and agents

- Read before UI work: impeccable `shape` for the upload and storage states, then impeccable; emil `break-ui` for huge, broken and missing files; impeccable `harden` (Arabic file names, 0-byte files).
- Review after each part: `/review`, `test-writer`, `security-auditor` (MIME types, SVG, download names).

## Out of scope

- Compression or resizing of images, cloud storage, sharing links.
