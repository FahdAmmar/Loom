import { beforeEach, describe, expect, it } from "vitest";

import { idbCommitIfRevision, idbDelete, idbGet, idbGetMany, idbSet } from "@/api/idbStorage";

describe("idbStorage", () => {
  it("returns undefined for a key that was never set", async () => {
    expect(await idbGet("missing-key")).toBeUndefined();
  });

  it("round-trips a value through set and get", async () => {
    await idbSet("greeting", { text: "hello" });
    expect(await idbGet("greeting")).toEqual({ text: "hello" });
  });

  it("overwrites an existing value for the same key", async () => {
    await idbSet("counter", 1);
    await idbSet("counter", 2);
    expect(await idbGet("counter")).toBe(2);
  });

  it("removes a value on delete", async () => {
    await idbSet("temp", "value");
    await idbDelete("temp");
    expect(await idbGet("temp")).toBeUndefined();
  });

  it("keeps different keys independent", async () => {
    await idbSet("a", "first");
    await idbSet("b", "second");
    expect(await idbGet("a")).toBe("first");
    expect(await idbGet("b")).toBe("second");
  });
});

describe("idbGetMany", () => {
  it("reads several keys in one go, in the order asked, undefined for a missing one", async () => {
    await idbSet("a", 1);
    await idbSet("b", "two");

    expect(await idbGetMany(["b", "missing", "a"])).toEqual(["two", undefined, 1]);
  });
});

describe("idbCommitIfRevision", () => {
  // The guard and data keys are shared by every test below; each starts from nothing.
  beforeEach(async () => {
    await idbDelete("rev");
    await idbDelete("data");
  });

  it("writes the entries and bumps the guard when the guard is as expected", async () => {
    await idbSet("rev", 3);

    const result = await idbCommitIfRevision("rev", 3, { data: { v: 1 } });

    expect(result).toEqual({ ok: true, current: 4 });
    expect(await idbGet("data")).toEqual({ v: 1 });
    expect(await idbGet("rev")).toBe(4);
  });

  it("treats a missing guard as revision 0", async () => {
    expect(await idbCommitIfRevision("rev", 0, { data: "first" })).toEqual({
      ok: true,
      current: 1,
    });
    expect(await idbGet("rev")).toBe(1);
  });

  it("writes nothing, and reports the stored revision, when the guard has moved on", async () => {
    await idbSet("rev", 5);
    await idbSet("data", "theirs");

    const result = await idbCommitIfRevision("rev", 3, { data: "mine" });

    expect(result).toEqual({ ok: false, current: 5 });
    expect(await idbGet("data")).toBe("theirs");
    expect(await idbGet("rev")).toBe(5);
  });

  it("lets only one of two commits from the same revision win", async () => {
    await idbSet("rev", 1);

    const [first, second] = await Promise.all([
      idbCommitIfRevision("rev", 1, { data: "first" }),
      idbCommitIfRevision("rev", 1, { data: "second" }),
    ]);

    expect([first.ok, second.ok].sort()).toEqual([false, true]);
    expect(await idbGet("rev")).toBe(2);
    expect(await idbGet("data")).toBe(first.ok ? "first" : "second");
  });
});
