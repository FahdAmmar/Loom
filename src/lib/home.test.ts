import { describe, expect, it } from "vitest";

import { formatRelativeTime, pickAttentionTasks } from "@/lib/home";
import type { Task } from "@/lib/tasks";

const TODAY = "2026-11-07";

function task(overrides: Partial<Task>): Task {
  return {
    blockId: "b",
    pageId: "p",
    pageTitle: "Page",
    text: "Task",
    checked: false,
    due: null,
    priority: null,
    ...overrides,
  };
}

describe("pickAttentionTasks", () => {
  it("keeps only open tasks that are overdue or due today", () => {
    const tasks = [
      task({ blockId: "overdue", due: "2026-11-01" }),
      task({ blockId: "today", due: TODAY }),
      task({ blockId: "later", due: "2026-12-01" }),
      task({ blockId: "undated" }),
      task({ blockId: "done", due: "2026-11-01", checked: true }),
    ];

    expect(pickAttentionTasks(tasks, TODAY, 10).map((t) => t.blockId)).toEqual([
      "overdue",
      "today",
    ]);
  });

  it("puts the earliest date first, then the most urgent priority", () => {
    const tasks = [
      task({ blockId: "today-low", due: TODAY, priority: 3 }),
      task({ blockId: "today-high", due: TODAY, priority: 1 }),
      task({ blockId: "old", due: "2026-10-01" }),
    ];

    expect(pickAttentionTasks(tasks, TODAY, 10).map((t) => t.blockId)).toEqual([
      "old",
      "today-high",
      "today-low",
    ]);
  });

  it("stops at the limit and does not change its input", () => {
    const tasks = [
      task({ blockId: "a", due: "2026-11-02" }),
      task({ blockId: "b", due: "2026-11-03" }),
      task({ blockId: "c", due: "2026-11-04" }),
    ];
    const before = tasks.map((t) => t.blockId);

    expect(pickAttentionTasks(tasks, TODAY, 2)).toHaveLength(2);
    expect(tasks.map((t) => t.blockId)).toEqual(before);
  });

  it("returns an empty list for no tasks", () => {
    expect(pickAttentionTasks([], TODAY, 5)).toEqual([]);
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-11-07T12:00:00.000Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it("says 'now' for the last few seconds", () => {
    expect(formatRelativeTime(ago(10_000), now, "en")).toBe("now");
  });

  it("uses the largest whole unit", () => {
    expect(formatRelativeTime(ago(5 * 60_000), now, "en")).toBe("5 minutes ago");
    expect(formatRelativeTime(ago(3 * 3_600_000), now, "en")).toBe("3 hours ago");
    expect(formatRelativeTime(ago(24 * 3_600_000), now, "en")).toBe("yesterday");
    expect(formatRelativeTime(ago(10 * 86_400_000), now, "en")).toBe("10 days ago");
    expect(formatRelativeTime(ago(400 * 86_400_000), now, "en")).toBe("last year");
  });

  it("treats a time in the future as 'now' instead of a negative age", () => {
    expect(formatRelativeTime(new Date(now.getTime() + 60_000).toISOString(), now, "en")).toBe(
      "now",
    );
  });

  it("writes Arabic with Arabic words", () => {
    expect(formatRelativeTime(ago(3 * 3_600_000), now, "ar")).toMatch(/\p{Script=Arabic}/u);
  });

  it("returns an empty string for an invalid date", () => {
    expect(formatRelativeTime("not a date", now, "en")).toBe("");
  });
});
