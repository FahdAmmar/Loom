import { afterEach, describe, expect, it, vi } from "vitest";

import { tabSync } from "@/api/tabSync";

/** Another tab: a second channel on the same name. */
function otherTab() {
  return new BroadcastChannel("loom-db");
}
const changed = (revision: number, writerId = "another-tab") => ({
  type: "db-changed",
  writerId,
  revision,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("tabSync — staleness", () => {
  it("starts fresh, on the revision it was given", () => {
    tabSync.start(4);
    expect(tabSync.isStale()).toBe(false);
    expect(tabSync.revision()).toBe(4);
  });

  it("becomes stale when another tab reports a higher revision", () => {
    tabSync.start(4);
    otherTab().postMessage(changed(5));

    expect(tabSync.isStale()).toBe(true);
    expect(tabSync.revision()).toBe(4); // still the revision this tab's data is based on
  });

  it.each([4, 3])("ignores a report of revision %i when this tab is already on 4", (rev) => {
    tabSync.start(4);
    otherTab().postMessage(changed(rev));
    expect(tabSync.isStale()).toBe(false);
  });

  it("ignores its own messages", () => {
    tabSync.start(4);
    otherTab().postMessage(changed(9, tabSync.writerId));
    expect(tabSync.isStale()).toBe(false);
  });

  it.each([null, "text", { type: "something-else", revision: 9 }, { type: "db-changed" }])(
    "ignores a malformed message: %j",
    (data) => {
      tabSync.start(4);
      otherTab().postMessage(data);
      expect(tabSync.isStale()).toBe(false);
    },
  );

  it("tells subscribers once, however many reports arrive", () => {
    tabSync.start(1);
    const listener = vi.fn();
    tabSync.subscribe(listener);

    const tab = otherTab();
    tab.postMessage(changed(2));
    tab.postMessage(changed(3));

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops telling a subscriber that unsubscribed", () => {
    tabSync.start(1);
    const listener = vi.fn();
    const unsubscribe = tabSync.subscribe(listener);
    unsubscribe();

    tabSync.markStale();
    expect(listener).not.toHaveBeenCalled();
  });

  it("resume clears the flag, adopts the stored revision and tells subscribers", () => {
    tabSync.start(1);
    tabSync.markStale();
    const listener = vi.fn();
    tabSync.subscribe(listener);

    tabSync.resume(7);

    expect(tabSync.isStale()).toBe(false);
    expect(tabSync.revision()).toBe(7);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("tabSync — announcing a commit", () => {
  it("remembers the new revision and tells the other tabs", () => {
    tabSync.start(1);
    const received: unknown[] = [];
    otherTab().onmessage = (event) => received.push(event.data);

    tabSync.committed(2);

    expect(tabSync.revision()).toBe(2);
    expect(received).toEqual([changed(2, tabSync.writerId)]);
  });

  it("does not make this tab stale", () => {
    tabSync.start(1);
    tabSync.committed(2);
    expect(tabSync.isStale()).toBe(false);
  });
});

describe("tabSync — without BroadcastChannel (an old browser)", () => {
  it("still tracks revisions and staleness, it just cannot be told about other tabs", () => {
    vi.stubGlobal("BroadcastChannel", undefined);

    expect(() => tabSync.start(1)).not.toThrow();
    expect(() => tabSync.committed(2)).not.toThrow();
    expect(tabSync.revision()).toBe(2);

    tabSync.markStale();
    expect(tabSync.isStale()).toBe(true);
  });
});

describe("tabSync — keeping this tab's version", () => {
  it("runs the registered handler", async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    tabSync.setKeepHandler(handler);

    await tabSync.keepThisTabsVersion();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("resolves when no handler is registered", async () => {
    await expect(tabSync.keepThisTabsVersion()).resolves.toBeUndefined();
  });
});
