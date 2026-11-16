import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initDb, mockDb } from "@/api/_mockDb";
import * as idb from "@/api/idbStorage";
import { idbCommitIfRevision, idbDelete, idbGet, idbSet } from "@/api/idbStorage";
import { tabSync } from "@/api/tabSync";
import type { Page } from "@/types/entities";

// Mirrors the private storage keys in _mockDb.ts — duplicated here rather
// than exported, since they're an internal persistence detail, not part of
// the module's public API.
const IDB_KEY = "loom-db-v1";
const LEGACY_LOCALSTORAGE_KEY = "loom-mock-db-v5";

function minimalDb(page: Page) {
  return {
    workspaces: {},
    pages: { [page.id]: page },
    blocks: {},
    links: {},
    tags: {},
    pageTags: {},
    pageProperties: {},
    templates: {},
  };
}

beforeEach(async () => {
  await idbDelete(IDB_KEY);
});

describe("initDb", () => {
  it("seeds and persists demo content when nothing exists anywhere", async () => {
    await initDb();

    const db = mockDb.read();
    expect(Object.keys(db.pages).length).toBeGreaterThan(0);

    const stored = await idbGet<{ pages: Record<string, unknown> }>(IDB_KEY);
    expect(stored?.pages).toBeDefined();
  });

  it("migrates a pre-existing localStorage database into IndexedDB, then removes it", async () => {
    const legacyPage: Page = {
      id: "page-legacy",
      workspaceId: "default",
      parentId: null,
      title: "From before the migration",
      isFavorite: false,
      order: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    localStorage.setItem(LEGACY_LOCALSTORAGE_KEY, JSON.stringify(minimalDb(legacyPage)));

    await initDb();

    expect(mockDb.read().pages["page-legacy"]).toBeDefined();
    expect(localStorage.getItem(LEGACY_LOCALSTORAGE_KEY)).toBeNull();

    const stored = await idbGet<{ pages: Record<string, unknown> }>(IDB_KEY);
    expect(stored?.pages["page-legacy"]).toBeDefined();
  });

  it("prefers data already in IndexedDB over reseeding", async () => {
    const persistedPage: Page = {
      id: "page-persisted",
      workspaceId: "default",
      parentId: null,
      title: "Already saved",
      isFavorite: false,
      order: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    await idbSet(IDB_KEY, minimalDb(persistedPage));

    await initDb();

    expect(mockDb.read().pages["page-persisted"]).toBeDefined();
    expect(mockDb.read().pages["page-welcome"]).toBeUndefined();
  });

  it("permanently purges a page trashed more than 30 days ago", async () => {
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    const oldTrashedPage: Page = {
      id: "page-old-trash",
      workspaceId: "default",
      parentId: null,
      title: "Long gone",
      isFavorite: false,
      deletedAt: fortyDaysAgo,
      order: 0,
      createdAt: fortyDaysAgo,
      updatedAt: fortyDaysAgo,
    };
    await idbSet(IDB_KEY, minimalDb(oldTrashedPage));

    await initDb();

    expect(mockDb.read().pages["page-old-trash"]).toBeUndefined();
  });

  it("takes a purged page out of other rows' relations at startup", async () => {
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    const gone: Page = {
      id: "page-expired",
      workspaceId: "default",
      parentId: null,
      title: "Expired",
      isFavorite: false,
      deletedAt: fortyDaysAgo,
      order: 0,
      createdAt: fortyDaysAgo,
      updatedAt: fortyDaysAgo,
    };
    const row: Page = { ...gone, id: "page-row", title: "Row", deletedAt: undefined };
    const db = minimalDb(gone);
    db.pages[row.id] = row;
    db.pageProperties = {
      "prop-1": {
        id: "prop-1",
        pageId: row.id,
        key: "Project",
        type: "relation",
        value: [gone.id, row.id],
      },
    } as never;
    await idbSet(IDB_KEY, db);

    await initDb();

    expect(mockDb.read().pages[gone.id]).toBeUndefined();
    expect(mockDb.read().pageProperties["prop-1"]?.value).toEqual([row.id]);
  });

  it("keeps a page trashed more recently than the retention window", async () => {
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const recentlyTrashedPage: Page = {
      id: "page-recent-trash",
      workspaceId: "default",
      parentId: null,
      title: "Still in Trash",
      isFavorite: false,
      deletedAt: fiveDaysAgo,
      order: 0,
      createdAt: fiveDaysAgo,
      updatedAt: fiveDaysAgo,
    };
    await idbSet(IDB_KEY, minimalDb(recentlyTrashedPage));

    await initDb();

    expect(mockDb.read().pages["page-recent-trash"]).toBeDefined();
  });
});

describe("mockDb.revision", () => {
  it("is stable while nothing is written", () => {
    const before = mockDb.revision();
    mockDb.read();
    mockDb.read();
    expect(mockDb.revision()).toBe(before);
  });

  it("changes on every write, reset and demo restore", () => {
    const seen = new Set([mockDb.revision()]);
    mockDb.write({ ...mockDb.read() });
    seen.add(mockDb.revision());
    mockDb.resetToDemo();
    seen.add(mockDb.revision());
    mockDb.resetForTests();
    seen.add(mockDb.revision());
    expect(seen.size).toBe(4);
  });

  it("changes when initDb replaces the cache with persisted data", async () => {
    const page: Page = {
      id: "page-persisted",
      workspaceId: "default",
      parentId: null,
      title: "Persisted",
      isFavorite: false,
      order: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    await idbSet(IDB_KEY, minimalDb(page));
    const before = mockDb.revision();

    await initDb();

    expect(mockDb.revision()).not.toBe(before);
  });
});

// A second tab is simulated against the same (fake) IndexedDB: it commits with
// `idbCommitIfRevision` and announces itself on the same channel a real tab would use.
describe("persistence across two tabs", () => {
  const REV_KEY = "loom-db-rev";

  const pageNamed = (id: string, title: string): Page => ({
    id,
    workspaceId: "default",
    parentId: null,
    title,
    isFavorite: false,
    order: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  });

  async function storedRevision(): Promise<number> {
    return (await idbGet<number>(REV_KEY)) ?? 0;
  }

  /** Another tab saves `title` as its version of the database and, like a real tab, says so. */
  async function otherTabSaves(title: string, { announce = true } = {}) {
    const before = await storedRevision();
    const result = await idbCommitIfRevision(REV_KEY, before, {
      [IDB_KEY]: minimalDb(pageNamed("page-other", title)),
    });
    expect(result.ok).toBe(true);
    if (announce) {
      new BroadcastChannel("loom-db").postMessage({
        type: "db-changed",
        writerId: "another-tab",
        revision: result.current,
      });
    }
    return result.current;
  }

  async function storedTitles(): Promise<string[]> {
    const stored = await idbGet<{ pages: Record<string, Page> }>(IDB_KEY);
    return Object.values(stored?.pages ?? {}).map((page) => page.title);
  }

  function renameFirstPage(title: string) {
    const db = mockDb.read();
    const [first] = Object.values(db.pages);
    mockDb.write({ ...db, pages: { ...db.pages, [first.id]: { ...first, title } } });
  }

  beforeEach(async () => {
    await idbDelete(REV_KEY);
    await initDb();
  });

  it("starts on the revision found in storage and is not stale", async () => {
    expect(tabSync.revision()).toBe(await storedRevision());
    expect(tabSync.isStale()).toBe(false);
  });

  it("saves a write and moves the stored revision on by one", async () => {
    const before = await storedRevision();

    renameFirstPage("Renamed here");
    await mockDb.whenPersisted();

    expect(await storedTitles()).toContain("Renamed here");
    expect(await storedRevision()).toBe(before + 1);
    expect(tabSync.revision()).toBe(before + 1);
    expect(tabSync.isStale()).toBe(false);
  });

  it("tells other tabs about the revision it saved", async () => {
    const heard: unknown[] = [];
    const other = new BroadcastChannel("loom-db");
    other.onmessage = (event) => heard.push(event.data);

    renameFirstPage("Renamed here");
    await mockDb.whenPersisted();

    expect(heard).toEqual([
      { type: "db-changed", writerId: tabSync.writerId, revision: await storedRevision() },
    ]);
  });

  it("goes stale when another tab saves, and then does not write over it", async () => {
    await otherTabSaves("Saved in the other tab");
    expect(tabSync.isStale()).toBe(true);
    const revision = await storedRevision();

    renameFirstPage("Typed in this tab");
    await mockDb.whenPersisted();

    expect(await storedTitles()).toEqual(["Saved in the other tab"]);
    expect(await storedRevision()).toBe(revision);
    // The edit is not lost from this tab; it just is not saved.
    expect(Object.values(mockDb.read().pages).map((page) => page.title)).toContain(
      "Typed in this tab",
    );
  });

  it("still catches the conflict, at its next save, when no message ever arrived", async () => {
    await otherTabSaves("Saved in the other tab", { announce: false });
    expect(tabSync.isStale()).toBe(false);

    renameFirstPage("Typed in this tab");
    await mockDb.whenPersisted();

    expect(tabSync.isStale()).toBe(true);
    expect(await storedTitles()).toEqual(["Saved in the other tab"]);
  });

  it("keeps this tab's version on request: it is saved over the other tab's and announced", async () => {
    await otherTabSaves("Saved in the other tab");
    renameFirstPage("Typed in this tab");
    await mockDb.whenPersisted();
    const heard: unknown[] = [];
    const other = new BroadcastChannel("loom-db");
    other.onmessage = (event) => heard.push(event.data);

    await tabSync.keepThisTabsVersion();

    expect(await storedTitles()).toContain("Typed in this tab");
    expect(await storedTitles()).not.toContain("Saved in the other tab");
    expect(tabSync.isStale()).toBe(false);
    expect(tabSync.revision()).toBe(await storedRevision());
    expect(heard).toHaveLength(1);

    renameFirstPage("Typed again");
    await mockDb.whenPersisted();
    expect(await storedTitles()).toContain("Typed again");
  });

  it("tells subscribers when the tab goes stale and when it is back", async () => {
    const listener = vi.fn();
    tabSync.subscribe(listener);

    await otherTabSaves("Saved in the other tab");
    expect(listener).toHaveBeenCalledTimes(1);

    await tabSync.keepThisTabsVersion();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("a second tab opened afterwards starts from the saved data, not the seed", async () => {
    renameFirstPage("Saved by the first tab");
    await mockDb.whenPersisted();

    mockDb.resetForTests(); // a fresh tab: nothing in memory
    tabSync.resetForTests();
    await initDb();

    expect(Object.values(mockDb.read().pages).map((page) => page.title)).toContain(
      "Saved by the first tab",
    );
    expect(tabSync.revision()).toBe(await storedRevision());
  });
});

describe("a save that fails", () => {
  const failure = () => new DOMException("The quota has been exceeded.", "QuotaExceededError");

  function renameFirstPage(title: string) {
    const db = mockDb.read();
    const [first] = Object.values(db.pages);
    mockDb.write({ ...db, pages: { ...db.pages, [first.id]: { ...first, title } } });
  }

  beforeEach(async () => {
    await idbDelete("loom-db-rev");
    await initDb();
  });

  const unsubscribers: Array<() => void> = [];

  afterEach(() => {
    vi.restoreAllMocks();
    for (const unsubscribe of unsubscribers.splice(0)) unsubscribe();
  });

  it("is not reported while saving works", async () => {
    renameFirstPage("Fine");
    await mockDb.whenPersisted();
    expect(mockDb.persistFailed()).toBe(false);
  });

  it("is reported to subscribers, once, and the edit stays in memory", async () => {
    const listener = vi.fn();
    unsubscribers.push(mockDb.onPersistError(listener));
    vi.spyOn(idb, "idbCommitIfRevision").mockRejectedValue(failure());

    renameFirstPage("Too big to save");
    renameFirstPage("Still too big");
    await mockDb.whenPersisted();

    expect(mockDb.persistFailed()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(Object.values(mockDb.read().pages).map((p) => p.title)).toContain("Still too big");
  });

  it("clears once a later save goes through, and says so", async () => {
    const commit = vi.spyOn(idb, "idbCommitIfRevision").mockRejectedValueOnce(failure());
    const listener = vi.fn();
    unsubscribers.push(mockDb.onPersistError(listener));

    renameFirstPage("First attempt");
    await mockDb.whenPersisted();
    expect(mockDb.persistFailed()).toBe(true);

    commit.mockRestore();
    renameFirstPage("Second attempt");
    await mockDb.whenPersisted();

    expect(mockDb.persistFailed()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2); // failed, then recovered
    expect((await idbGet<{ pages: Record<string, Page> }>(IDB_KEY))?.pages).toBeDefined();
  });

  it("can be retried without another edit", async () => {
    vi.spyOn(idb, "idbCommitIfRevision").mockRejectedValueOnce(failure());
    renameFirstPage("Needs a retry");
    await mockDb.whenPersisted();
    expect(mockDb.persistFailed()).toBe(true);

    mockDb.retryPersist();
    await mockDb.whenPersisted();

    expect(mockDb.persistFailed()).toBe(false);
    const stored = await idbGet<{ pages: Record<string, Page> }>(IDB_KEY);
    expect(Object.values(stored?.pages ?? {}).map((p) => p.title)).toContain("Needs a retry");
  });

  it("is not mistaken for another tab having saved", async () => {
    vi.spyOn(idb, "idbCommitIfRevision").mockRejectedValue(failure());

    renameFirstPage("Too big to save");
    await mockDb.whenPersisted();

    expect(tabSync.isStale()).toBe(false);
  });

  it("is not reported for a tab that is merely stale", async () => {
    tabSync.markStale();
    renameFirstPage("Skipped, not failed");
    await mockDb.whenPersisted();
    expect(mockDb.persistFailed()).toBe(false);
  });
});

describe("durable storage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is requested once at startup when the browser has not granted it yet", async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("navigator", {
      ...navigator,
      storage: { persisted: vi.fn().mockResolvedValue(false), persist },
    });

    await initDb();
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
  });

  it("is not requested again once granted", async () => {
    const persist = vi.fn().mockResolvedValue(true);
    const persisted = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("navigator", { ...navigator, storage: { persisted, persist } });

    await initDb();
    await vi.waitFor(() => expect(persisted).toHaveBeenCalled());
    expect(persist).not.toHaveBeenCalled();
  });

  it("never stops startup, whatever the browser answers", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      storage: {
        persisted: vi.fn().mockRejectedValue(new Error("nope")),
        persist: vi.fn().mockRejectedValue(new Error("nope")),
      },
    });

    await expect(initDb()).resolves.toBeUndefined();
  });
});
