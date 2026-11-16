---
source: both
size: M
depends-on: []
---

# Part 1: attachment store and migration

## Goal

Attachments have their own storage and the database blob shrinks to text only. The app looks and behaves exactly as before.

## Behavior

- Existing images and files keep showing after the update, with no visible step. Migration runs once at startup and can be interrupted and resumed.
- If migration fails, the old data URI is left untouched (never delete before the new copy is committed).
- No new interface in this part.

## Implementation

- **Files:** new `src/api/attachments.ts` (`putAttachment(blob) -> id`, `getAttachment(id) -> Blob | null`, `deleteAttachments(ids)`); change `commit()` and `schedulePersist()` in `src/api/_mockDb.ts` so pending attachment writes ride in the same `idbCommitIfRevision` entries map; `normalizeDb` in the same file gets the migration step.
- **Data:** `Block.content` for `image` and `file` gains optional `attachmentId: string` (type stays `Record<string, unknown>` in `src/types/entities.ts`; add a small typed reader in `src/lib/attachments.ts`). `src/api/backupSchema.ts` already uses loose objects, so old backups import.
- **Migration:** `src/lib/attachments.ts` has pure `dataUrlToBlob(url)` and `collectDataUrlBlocks(blocks)`. Only `data:` URLs over a small threshold (for example 16 KB) move; short ones stay inline.
- **Garbage collection:** `collectOrphanIds(blocks, storedIds)` is pure; `emptyTrash`, `permanentlyDeletePage` and block deletion call it, then `deleteAttachments`.
- **Hydration:** attachments are not loaded at startup. `getAttachment` is read on demand.
- **Text:** none (no UI).
- **Dependencies:** none.

## Skills and agents

- Review after: `/review`, `test-writer` (all of `src/lib/attachments.ts` and `src/api/attachments.ts`), `security-auditor` (data URL parsing, MIME allow-list).

## Tests

- Unit: `dataUrlToBlob` (valid, malformed, huge, non-base64), `collectDataUrlBlocks`, `collectOrphanIds`.
- API: put, get, delete; migration is idempotent; a failed write keeps the data URI; two tabs cannot both migrate (the revision guard rejects the second).
- End-to-end: none (part 2 covers the flow).

## Acceptance criteria

- [ ] A workspace with 20 data-URI images opens with every image intact after migration, and a second start migrates nothing.
- [ ] The persisted database key no longer contains any data URI above the threshold.
- [ ] Deleting a page and emptying the trash removes its attachments; a page with a version copy keeps them until the version is pruned.
- [ ] The image flow in `e2e/smoke.e2e.ts` ("enlarges an image in a dialog...") still passes unchanged.

## Out of scope

- UI changes, a higher size cap, export (parts 2 and 3).
