import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initDb, mockDb } from "@/api/_mockDb";
import * as idb from "@/api/idbStorage";
import { tabSync } from "@/api/tabSync";
import type { Page } from "@/types/entities";

const IDB_KEY = "loom-db-v1";
const REV_KEY = "loom-db-rev";

const otherTabsPage: Page = {
  id: "page-from-other-tab",
  workspaceId: "default",
  parentId: null,
  title: "Created by the tab that won",
  isFavorite: false,
  order: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const otherTabsDb = {
  workspaces: {},
  pages: { [otherTabsPage.id]: otherTabsPage },
  blocks: {},
  links: {},
  tags: {},
  pageTags: {},
  pageProperties: {},
  templates: {},
  pageVersions: {},
};

const realGetMany = idb.idbGetMany;

/** Runs `afterRead` right after startup has read storage and before it writes — the one
 * moment in which two tabs opening together can collide. */
function interleave(afterRead: (readRevision: number) => Promise<void>, times = 1) {
  const spy = vi.spyOn(idb, "idbGetMany");
  const implementation = (async (keys: readonly string[]) => {
    const values = await realGetMany(keys);
    await afterRead(typeof values[1] === "number" ? values[1] : 0);
    return values;
  }) as typeof idb.idbGetMany;
  if (times === 1) spy.mockImplementationOnce(implementation);
  else spy.mockImplementation(implementation);
  return spy;
}

beforeEach(async () => {
  await idb.idbDelete(IDB_KEY);
  await idb.idbDelete(REV_KEY);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("initDb when another tab commits while it starts", () => {
  it("reads again and adopts the other tab's data instead of overwriting it", async () => {
    const spy = interleave(async (revision) => {
      await idb.idbCommitIfRevision(REV_KEY, revision, { [IDB_KEY]: otherTabsDb });
    });

    await initDb();

    expect(mockDb.read().pages[otherTabsPage.id]?.title).toBe(otherTabsPage.title);
    expect(tabSync.isStale()).toBe(false);
    expect(tabSync.revision()).toBe(1);
    expect(await idb.idbGet<number>(REV_KEY)).toBe(1);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("gives up after a few collisions: in-memory data, stale, nothing written over the winner", async () => {
    // Startup only writes when it has something to fix; here, a page trashed long ago.
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    const expired: Page = {
      ...otherTabsPage,
      id: "page-expired",
      title: "Trashed long ago",
      deletedAt: fortyDaysAgo,
    };
    const withExpiredPage = {
      ...otherTabsDb,
      pages: { ...otherTabsDb.pages, [expired.id]: expired },
    };
    await idb.idbSet(IDB_KEY, withExpiredPage);
    // Every read is followed by another tab's commit, so this tab's commit can never win.
    const spy = interleave(async (revision) => {
      await idb.idbCommitIfRevision(REV_KEY, revision, { [IDB_KEY]: withExpiredPage });
    }, 3);

    await initDb();

    expect(tabSync.isStale()).toBe(true);
    expect(mockDb.read().pages[otherTabsPage.id]).toBeDefined();
    const stored = await idb.idbGet<{ pages: Record<string, Page> }>(IDB_KEY);
    expect(stored?.pages[expired.id]).toBeDefined(); // this tab's sweep was not written
    expect(spy).toHaveBeenCalledTimes(3);
  });
});
