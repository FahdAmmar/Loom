import { describe, expect, it } from "vitest";

import { makeBlock, makePage } from "@/test/fixtures";
import {
  applyTaskMeta,
  bucketTask,
  collectTasks,
  compareTasks,
  countOpenByBucket,
  filterTasks,
  groupTasksByDue,
  groupTasksByPage,
  isTaskPriority,
  type Task,
} from "@/lib/tasks";

const pageA = makePage({ id: "a", title: "Alpha" });
const pageB = makePage({ id: "b", title: "Beta" });
const trashed = makePage({ id: "t", title: "Gone", deletedAt: "2026-01-02T00:00:00.000Z" });
const pagesById = { a: pageA, b: pageB, t: trashed };

const TODAY = "2026-10-21";

const blocks = [
  makeBlock(
    "checklist",
    { html: "<strong>Write</strong> docs", checked: false },
    { pageId: "b" },
  ),
  makeBlock("checklist", { html: "Ship it", checked: true }, { pageId: "a" }),
  makeBlock("checklist", { html: "", checked: false }, { pageId: "a" }),
  makeBlock("paragraph", { html: "Not a task" }, { pageId: "a" }),
  makeBlock("checklist", { html: "Deleted page task", checked: false }, { pageId: "t" }),
  makeBlock("checklist", { html: "Orphan", checked: false }, { pageId: "missing" }),
];

function task(overrides: Partial<Task> = {}): Task {
  return {
    blockId: "b",
    pageId: "a",
    pageTitle: "Alpha",
    text: "A task",
    checked: false,
    due: null,
    priority: null,
    ...overrides,
  };
}

describe("collectTasks", () => {
  const tasks = collectTasks(blocks, pagesById);

  it("keeps only non-empty checklist items on live pages", () => {
    expect(tasks.map((t) => t.text)).toEqual(["Write docs", "Ship it"]);
  });

  it("strips markup and reads the checked state", () => {
    expect(tasks[0].checked).toBe(false);
    expect(tasks[1].checked).toBe(true);
  });

  it("reads a stored due date and priority", () => {
    const [read] = collectTasks(
      [makeBlock("checklist", { html: "x", due: "2026-12-01", priority: 2 }, { pageId: "a" })],
      pagesById,
    );
    expect(read.due).toBe("2026-12-01");
    expect(read.priority).toBe(2);
  });

  it("gives a task no date and no priority when none is stored", () => {
    expect(tasks[0].due).toBeNull();
    expect(tasks[0].priority).toBeNull();
  });

  it("ignores stored values that are not a real date or a priority from 1 to 3", () => {
    const bad = [
      { due: "2026-02-30", priority: 0 },
      { due: "tomorrow", priority: 4 },
      { due: 20261201, priority: "1" },
      { due: "2026-1-5", priority: 1.5 },
      { due: null, priority: null },
    ];
    const read = collectTasks(
      bad.map((meta) => makeBlock("checklist", { html: "x", ...meta }, { pageId: "a" })),
      pagesById,
    );
    expect(read.map((t) => [t.due, t.priority])).toEqual(bad.map(() => [null, null]));
  });
});

describe("isTaskPriority", () => {
  it("accepts 1, 2 and 3 only", () => {
    expect([1, 2, 3].every(isTaskPriority)).toBe(true);
    expect([0, 4, "1", null, undefined, 2.5].some(isTaskPriority)).toBe(false);
  });
});

describe("bucketTask", () => {
  it("has no bucket for a task without a date", () => {
    expect(bucketTask({ due: null }, TODAY)).toBe("none");
  });

  it("separates yesterday, today and tomorrow", () => {
    expect(bucketTask({ due: "2026-10-20" }, TODAY)).toBe("overdue");
    expect(bucketTask({ due: "2026-10-21" }, TODAY)).toBe("today");
    expect(bucketTask({ due: "2026-10-22" }, TODAY)).toBe("upcoming");
  });

  it("is right across a month end and a year end", () => {
    expect(bucketTask({ due: "2026-10-31" }, "2026-11-01")).toBe("overdue");
    expect(bucketTask({ due: "2026-11-01" }, "2026-10-31")).toBe("upcoming");
    expect(bucketTask({ due: "2026-12-31" }, "2027-01-01")).toBe("overdue");
    expect(bucketTask({ due: "2027-01-01" }, "2026-12-31")).toBe("upcoming");
  });

  it("compares dates, not their digits as numbers (a single-digit day sorts correctly)", () => {
    expect(bucketTask({ due: "2026-10-09" }, "2026-10-10")).toBe("overdue");
    expect(bucketTask({ due: "2026-10-10" }, "2026-10-09")).toBe("upcoming");
  });

  it("depends only on the key passed in, so the result changes at midnight", () => {
    const due = { due: "2026-10-21" };
    expect(bucketTask(due, "2026-10-21")).toBe("today");
    expect(bucketTask(due, "2026-10-22")).toBe("overdue");
  });
});

describe("filterTasks", () => {
  const tasks = collectTasks(blocks, pagesById);

  it("filters by status", () => {
    expect(filterTasks(tasks, "open", TODAY).map((t) => t.text)).toEqual(["Write docs"]);
    expect(filterTasks(tasks, "done", TODAY).map((t) => t.text)).toEqual(["Ship it"]);
    expect(filterTasks(tasks, "all", TODAY)).toHaveLength(2);
  });

  it("filters by date bucket, and only ever shows open tasks", () => {
    const set = [
      task({ blockId: "1", due: "2026-10-01" }),
      task({ blockId: "2", due: "2026-10-01", checked: true }),
      task({ blockId: "3", due: TODAY }),
      task({ blockId: "4", due: "2026-11-01" }),
      task({ blockId: "5" }),
    ];
    const ids = (filter: "overdue" | "today" | "upcoming" | "none") =>
      filterTasks(set, filter, TODAY).map((t) => t.blockId);
    expect(ids("overdue")).toEqual(["1"]);
    expect(ids("today")).toEqual(["3"]);
    expect(ids("upcoming")).toEqual(["4"]);
    expect(ids("none")).toEqual(["5"]);
  });
});

describe("countOpenByBucket", () => {
  it("counts open tasks per bucket and skips finished ones", () => {
    const counts = countOpenByBucket(
      [
        task({ due: "2026-10-01" }),
        task({ due: "2026-10-02" }),
        task({ due: "2026-10-03", checked: true }),
        task({ due: TODAY }),
        task(),
      ],
      TODAY,
    );
    expect(counts).toEqual({ overdue: 2, today: 1, upcoming: 0, none: 1 });
  });
});

describe("compareTasks", () => {
  it("puts the earlier date first, then the more urgent priority", () => {
    const sorted = [
      task({ blockId: "late-p1", due: "2026-10-30", priority: 1 }),
      task({ blockId: "early-p3", due: "2026-10-02", priority: 3 }),
      task({ blockId: "early-p1", due: "2026-10-02", priority: 1 }),
    ].sort(compareTasks);
    expect(sorted.map((t) => t.blockId)).toEqual(["early-p1", "early-p3", "late-p1"]);
  });

  it("puts tasks without a date, or without a priority, after the others", () => {
    const sorted = [
      task({ blockId: "no-date", priority: 1 }),
      task({ blockId: "no-priority", due: "2026-10-02" }),
      task({ blockId: "p2", due: "2026-10-02", priority: 2 }),
    ].sort(compareTasks);
    expect(sorted.map((t) => t.blockId)).toEqual(["p2", "no-priority", "no-date"]);
  });

  it("keeps the original order for equal tasks", () => {
    const sorted = [
      task({ blockId: "1" }),
      task({ blockId: "2" }),
      task({ blockId: "3" }),
    ].sort(compareTasks);
    expect(sorted.map((t) => t.blockId)).toEqual(["1", "2", "3"]);
  });
});

describe("groupTasksByPage", () => {
  it("orders groups by page title", () => {
    const groups = groupTasksByPage(collectTasks(blocks, pagesById));
    expect(groups.map((g) => g.pageTitle)).toEqual(["Alpha", "Beta"]);
    expect(groups[0].tasks).toHaveLength(1);
  });

  it("returns nothing for no tasks", () => {
    expect(groupTasksByPage([])).toEqual([]);
  });
});

describe("groupTasksByDue", () => {
  const set = [
    task({ blockId: "someday" }),
    task({ blockId: "later", due: "2026-12-01" }),
    task({ blockId: "done", due: "2026-10-01", checked: true }),
    task({ blockId: "now", due: TODAY }),
    task({ blockId: "old-p2", due: "2026-10-01", priority: 2 }),
    task({ blockId: "old-p1", due: "2026-10-01", priority: 1 }),
  ];

  it("lists groups from most to least urgent, with finished tasks last", () => {
    expect(groupTasksByDue(set, TODAY).map((g) => g.key)).toEqual([
      "overdue",
      "today",
      "upcoming",
      "none",
      "done",
    ]);
  });

  it("sorts inside a group and files a finished overdue task under done", () => {
    const groups = groupTasksByDue(set, TODAY);
    expect(groups[0].tasks.map((t) => t.blockId)).toEqual(["old-p1", "old-p2"]);
    expect(groups[4].tasks.map((t) => t.blockId)).toEqual(["done"]);
  });

  it("leaves out empty groups and returns nothing for no tasks", () => {
    expect(groupTasksByDue([task({ due: TODAY })], TODAY).map((g) => g.key)).toEqual(["today"]);
    expect(groupTasksByDue([], TODAY)).toEqual([]);
  });

  it("does not reorder the list it was given", () => {
    const input = [
      task({ blockId: "b", due: "2026-10-03" }),
      task({ blockId: "a", due: "2026-10-01" }),
    ];
    groupTasksByDue(input, TODAY);
    expect(input.map((t) => t.blockId)).toEqual(["b", "a"]);
  });
});

describe("applyTaskMeta", () => {
  it("sets a due date and a priority and keeps the other keys", () => {
    const content = { html: "x", checked: true };
    expect(applyTaskMeta(content, { due: "2026-12-01", priority: 2 })).toEqual({
      html: "x",
      checked: true,
      due: "2026-12-01",
      priority: 2,
    });
  });

  it("removes a key when its value is null, leaving no null behind", () => {
    const result = applyTaskMeta({ html: "x", due: "2026-12-01", priority: 1 }, { due: null });
    expect(result).toEqual({ html: "x", priority: 1 });
    expect("due" in result).toBe(false);
  });

  it("leaves keys that are not in the patch alone", () => {
    expect(applyTaskMeta({ html: "x", due: "2026-12-01" }, { priority: 3 })).toEqual({
      html: "x",
      due: "2026-12-01",
      priority: 3,
    });
  });

  it("does not change the content it was given", () => {
    const content = { html: "x", due: "2026-12-01" };
    applyTaskMeta(content, { due: null });
    expect(content).toEqual({ html: "x", due: "2026-12-01" });
  });
});
