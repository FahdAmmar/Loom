---
paths:
  - "src/api/**/*.ts"
---

# API conventions

`src/api/` is the only layer allowed to touch persistence directly. No component, hook, or store should call `localStorage` or IndexedDB itself — it goes through a function here.

- Every exported function is `async`, even though it's backed by a local mock — this is what lets the mock be swapped for a real API later without touching any caller.
- Route through `api/_mockDb.ts` (localStorage-backed) or `api/idbStorage.ts` (IndexedDB-backed), not raw browser storage calls, so the simulated network delay (`networkDelay()`, development only: a production build answers at once) and seed-data behavior stay consistent across modules.
- Match the existing per-domain module shape: one file per entity (`pages.ts`, `blocks.ts`, `links.ts`, `tags.ts`, `templates.ts`, `workspaces.ts`, `pageProperties.ts`, `pageVersions.ts`, `dailyNotes.ts`, `search.ts`, `backup.ts`). A new entity gets a new file in this list, not a grab-bag added to an existing one.
- `api/client.ts` holds only `ApiError`. The app makes no network calls and has no HTTP client (Axios was removed). When a real backend exists, its client goes in this file and maps failures into `ApiError`.
- Errors: throw `ApiError` (from `api/client.ts`) with a status code, don't return a sentinel/null for a failure a caller must check — e.g. `throw new ApiError(\`No page found with id "${id}".\`, 404)`. Callers (usually a Zustand store action) catch it and translate into the store's `error` field.
- **Saving is revision-guarded.** `_mockDb.ts` commits the database through `idbCommitIfRevision` (a compare-and-set on `loom-db-rev`), never with a bare `idbSet`, so two tabs cannot silently overwrite each other; a tab that is behind (`tabSync.isStale()`) does not write at all, and nothing is written before `initDb()` has succeeded. Any new persisted key that must stay consistent with the database goes into the same `idbCommitIfRevision` call. A browser without `BroadcastChannel` still gets the revision check at each save.
- **A failed save is never swallowed.** If a commit rejects (quota, blocked storage), `_mockDb.ts` records it and notifies subscribers; the UI reads it through `src/api/persistence.ts` (`saveFailed`, `subscribe`, `retrySave`) and shows `PersistErrorBanner`. Subscribers outlive test resets, so `resetForTests()` must not clear them.
- Tests for this layer mock `networkDelay` to resolve instantly (already global via `src/test/setup.ts`) and assert on the shape of the returned/thrown value, not on `localStorage` internals.
