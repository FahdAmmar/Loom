import { beforeEach, describe, expect, it } from "vitest";

import { initDb } from "@/api/_mockDb";
import { exportWorkspace, importWorkspace } from "@/api/backup";
import { parseWorkspaceExport } from "@/api/backupSchema";
import * as blocksApi from "@/api/blocks";
import * as pagesApi from "@/api/pages";
import { listTasks, setTaskChecked, setTaskMeta } from "@/api/tasks";

beforeEach(async () => {
  await initDb();
});

describe("tasks api", () => {
  it("lists the demo checklist items", async () => {
    const tasks = await listTasks("default");
    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks.some((t) => t.text === "This one's still open")).toBe(true);
  });

  it("toggles a task and keeps the rest of its content", async () => {
    const before = (await listTasks("default")).find(
      (t) => t.text === "This one's still open",
    )!;
    expect(before.checked).toBe(false);
    await setTaskChecked(before.blockId, true);
    const after = (await listTasks("default")).find((t) => t.blockId === before.blockId)!;
    expect(after.checked).toBe(true);
    expect(after.text).toBe(before.text);
  });

  it("rejects an unknown block", async () => {
    await expect(setTaskChecked("missing", true)).rejects.toThrow(/No checklist item/);
  });
});

async function addChecklistItem(content: Record<string, unknown> = {}) {
  const page = await pagesApi.createPage({ workspaceId: "default", parentId: null });
  const block = await blocksApi.createBlock({
    pageId: page.id,
    type: "checklist",
    content: { html: "Pay rent", checked: false, ...content },
  });
  const find = async () => (await listTasks("default")).find((t) => t.blockId === block.id)!;
  return { block, find };
}

describe("setTaskMeta", () => {
  it("saves a due date and a priority and keeps the text and checked state", async () => {
    const { block, find } = await addChecklistItem({ checked: true });
    await setTaskMeta(block.id, { due: "2026-12-01", priority: 2 });

    const saved = await find();
    expect(saved).toMatchObject({
      text: "Pay rent",
      checked: true,
      due: "2026-12-01",
      priority: 2,
    });
  });

  it("changes only the fields in the patch", async () => {
    const { block, find } = await addChecklistItem({ due: "2026-12-01", priority: 1 });
    await setTaskMeta(block.id, { priority: 3 });
    expect(await find()).toMatchObject({ due: "2026-12-01", priority: 3 });
  });

  it("clears a value with null and stores no null", async () => {
    const { block, find } = await addChecklistItem({ due: "2026-12-01", priority: 1 });
    await setTaskMeta(block.id, { due: null });

    expect(await find()).toMatchObject({ due: null, priority: 1 });
    const stored = (await blocksApi.listBlocks(block.pageId)).find((b) => b.id === block.id)!;
    expect("due" in stored.content).toBe(false);
  });

  it.each(["2026-02-30", "2026-13-01", "01/12/2026", "tomorrow", ""])(
    "rejects the date %j with a 400 and saves nothing",
    async (due) => {
      const { block, find } = await addChecklistItem();
      await expect(setTaskMeta(block.id, { due })).rejects.toMatchObject({ status: 400 });
      expect((await find()).due).toBeNull();
    },
  );

  it.each([0, 4, 1.5, -1])("rejects priority %j with a 400", async (priority) => {
    const { block } = await addChecklistItem();
    // @ts-expect-error — the point of the test is a value the type does not allow
    await expect(setTaskMeta(block.id, { priority })).rejects.toMatchObject({ status: 400 });
  });

  it("rejects an unknown block and a block that is not a checklist item with a 404", async () => {
    await expect(setTaskMeta("missing", { priority: 1 })).rejects.toMatchObject({
      status: 404,
    });

    const page = await pagesApi.createPage({ workspaceId: "default", parentId: null });
    const paragraph = await blocksApi.createBlock({
      pageId: page.id,
      type: "paragraph",
      content: { html: "Not a task" },
    });
    await expect(setTaskMeta(paragraph.id, { priority: 1 })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("task dates survive other operations", () => {
  it("a backup export and restore keeps the due date and priority", async () => {
    const { block } = await addChecklistItem({ due: "2026-12-01", priority: 2 });

    const exported = await exportWorkspace("default");
    // Through JSON and the schema, exactly as a file restore does.
    const parsed = parseWorkspaceExport(JSON.stringify(exported));
    await setTaskMeta(block.id, { due: null, priority: null });
    await importWorkspace(parsed, "default");

    const restored = (await listTasks("default")).find((t) => t.blockId === block.id);
    expect(restored).toMatchObject({ due: "2026-12-01", priority: 2 });
  });

  it("duplicating a page copies each task's due date and priority", async () => {
    const { block } = await addChecklistItem({ due: "2026-12-01", priority: 3 });

    const copy = await pagesApi.duplicatePage(block.pageId);

    const copied = (await listTasks("default")).find((t) => t.pageId === copy.id);
    expect(copied).toMatchObject({ text: "Pay rent", due: "2026-12-01", priority: 3 });
  });
});
