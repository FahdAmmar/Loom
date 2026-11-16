---
source: both
size: M
depends-on: [storage-attachments/01-attachment-store.md]
---

# Part 2: images and files use the store

## Goal

Uploading, pasting or dropping an image or file saves it as an attachment. Larger files are allowed, and the user can see what attachments cost.

## Behavior

- Upload, paste and drop create an attachment and store its id. The image appears at once (an object URL), with a skeleton while a large one is read.
- The upload cap rises from 1.5 MB to 10 MB. Above it, the existing "too large" toast appears with the new number. The cap is one constant.
- Settings, next to the existing storage bar (`StorageStatus.tsx`): a line "Attachments: N files, X MB" and a button **Review attachments** that lists the largest files with the page that uses each, so the user can delete the heavy ones.
- A block whose attachment is missing (damaged backup) shows a muted "File not available" state, not a broken image icon.
- Keyboard: every control stays reachable; the list is a normal table. Phone: the list becomes cards. RTL and dark mode as elsewhere.

## Implementation

- **Files:** `src/features/editor/uploads.ts` (`MAX_UPLOAD_BYTES`, drop `readFileAsDataUrl` once nothing uses it), `ImageBlockView.tsx`, `FileBlockView.tsx`, `BlockRow.tsx` (reads `content.url` at lines 171 and 184, add `attachmentId`), a new hook `useAttachmentUrl(id)` in `src/features/editor/` that creates and revokes the object URL, `src/features/settings/components/StorageStatus.tsx` and a new `AttachmentsReview.tsx` beside it.
- **Data:** a `listAttachments()` function in `src/api/attachments.ts` returns id, size, type, and the pages that use it (derived from blocks, never stored twice).
- **Embeds and exports:** `EmbeddedBlockList` and `SplitPane` draw images only as "shown on the original page", so they need no change.
- **MIME handling:** images render only for an allow-list (`image/png`, `jpeg`, `gif`, `webp`, `avif`). SVG is downloaded or shown through `<img>` only, never inlined. File downloads use a sanitized name (`toSafeFileName` in `src/lib/fileName.ts`).
- **Text:** `attachments.summary`, `attachments.review`, `attachments.unavailable`, `upload.imageTooLarge` and `upload.fileTooLarge` get the new number.
- **Dependencies:** none.

## Skills and agents

- Read before UI work: impeccable `shape` (the review list), then impeccable and `polish`; emil `animation-performance` only if a skeleton is added; impeccable `adapt` (phone cards).
- Review after: `/review`, `test-writer`, impeccable `audit` and `harden`, `security-auditor`.

## Tests

- Unit: `useAttachmentUrl` revokes on unmount; `listAttachments` derives pages from blocks.
- Component: upload creates an attachment, missing attachment state, the review list deletes a file.
- End-to-end: a new `e2e/attachments.e2e.ts` (no upload flow is covered today; `smoke.e2e.ts` only enlarges an image): upload with `setInputFiles`, a 5 MB file, reload, Arabic.

## Acceptance criteria

- [ ] A 5 MB image can be uploaded, survives a reload and shows after the migration of part 1.
- [ ] No data URI is created by any new upload.
- [ ] Deleting the block frees the file, and "Review attachments" shows the new total.
- [ ] A missing attachment never throws; the block shows the muted state.

## Out of scope

- Image editing, captions beyond today's, an attachment gallery page.
