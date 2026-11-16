import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initDb, mockDb } from "@/api/_mockDb";
import * as idb from "@/api/idbStorage";
import { persistence } from "@/api/persistence";

function renameFirstPage(title: string) {
  const db = mockDb.read();
  const [first] = Object.values(db.pages);
  mockDb.write({ ...db, pages: { ...db.pages, [first.id]: { ...first, title } } });
}

beforeEach(async () => {
  await idb.idbDelete("loom-db-rev");
  await initDb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("persistence", () => {
  it("tells subscribers when saving fails and when it works again, until they unsubscribe", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const commit = vi
      .spyOn(idb, "idbCommitIfRevision")
      .mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
    const listener = vi.fn();
    const unsubscribe = persistence.subscribe(listener);
    expect(persistence.saveFailed()).toBe(false);

    renameFirstPage("Too big");
    await mockDb.whenPersisted();
    expect(persistence.saveFailed()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    commit.mockRestore();
    persistence.retrySave();
    await mockDb.whenPersisted();
    expect(persistence.saveFailed()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    vi.spyOn(idb, "idbCommitIfRevision").mockRejectedValueOnce(new Error("again"));
    renameFirstPage("Too big again");
    await mockDb.whenPersisted();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
