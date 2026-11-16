import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initDb, mockDb } from "@/api/_mockDb";
import * as idb from "@/api/idbStorage";

const IDB_KEY = "loom-db-v1";
const REV_KEY = "loom-db-rev";

type StoredDb = ReturnType<typeof mockDb.read>;

function renameFirstPage(title: string): string {
  const db = mockDb.read();
  const [id] = Object.keys(db.pages);
  mockDb.write({ ...db, pages: { ...db.pages, [id!]: { ...db.pages[id!]!, title } } });
  return id!;
}

beforeEach(async () => {
  await idb.idbDelete(IDB_KEY);
  await idb.idbDelete(REV_KEY);
  await initDb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("saving a burst of writes", () => {
  it("commits once for writes made in the same tick, with the newest data", async () => {
    const commit = vi.spyOn(idb, "idbCommitIfRevision");

    let id = "";
    for (let i = 1; i <= 8; i += 1) id = renameFirstPage(`edit ${i}`);
    await mockDb.whenPersisted();

    expect(commit).toHaveBeenCalledTimes(1);
    const stored = await idb.idbGet<StoredDb>(IDB_KEY);
    expect(stored?.pages[id]?.title).toBe("edit 8");
  });

  it("never leaves an older snapshot as the stored one when writes arrive during a commit", async () => {
    const id = renameFirstPage("first");
    // Let the first commit start, then write again while it is still running.
    await Promise.resolve();
    renameFirstPage("second");
    renameFirstPage("third");
    await mockDb.whenPersisted();

    const stored = await idb.idbGet<StoredDb>(IDB_KEY);
    expect(stored?.pages[id]?.title).toBe("third");
  });

  it("saves again for a write made after the previous burst was stored", async () => {
    const commit = vi.spyOn(idb, "idbCommitIfRevision");

    renameFirstPage("one");
    await mockDb.whenPersisted();
    const id = renameFirstPage("two");
    await mockDb.whenPersisted();

    expect(commit).toHaveBeenCalledTimes(2);
    const stored = await idb.idbGet<StoredDb>(IDB_KEY);
    expect(stored?.pages[id]?.title).toBe("two");
  });
});
