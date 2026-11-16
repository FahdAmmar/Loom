import { ApiError } from "@/api/client";
import { mockDb, networkDelay } from "@/api/_mockDb";
import { isValidDateKey } from "@/lib/dateKey";
import {
  applyTaskMeta,
  collectTasks,
  isTaskPriority,
  type Task,
  type TaskMetaPatch,
} from "@/lib/tasks";

/** Checklist items across every live page in the workspace. */
export async function listTasks(workspaceId: string): Promise<Task[]> {
  await networkDelay();
  const db = mockDb.read();
  const pagesById = Object.fromEntries(
    Object.values(db.pages)
      .filter((p) => p.workspaceId === workspaceId)
      .map((p) => [p.id, p]),
  );
  const blocks = Object.values(db.blocks).sort((a, b) => a.order - b.order);
  return collectTasks(blocks, pagesById);
}

export async function setTaskChecked(blockId: string, checked: boolean): Promise<void> {
  await networkDelay(90);
  const db = mockDb.read();
  const block = db.blocks[blockId];
  if (!block || block.type !== "checklist") {
    throw new ApiError(`No checklist item found with id "${blockId}".`, 404);
  }
  db.blocks[blockId] = { ...block, content: { ...block.content, checked } };
  mockDb.write(db);
}

/** Sets or clears (with `null`) a task's due date and priority; keys left out are untouched. */
export async function setTaskMeta(blockId: string, patch: TaskMetaPatch): Promise<void> {
  await networkDelay(90);
  // Validated at the boundary: a real server would reject these too, and bad values
  // must never reach storage, where every reader would have to guard against them.
  if (patch.due != null && !isValidDateKey(patch.due)) {
    throw new ApiError(`"${patch.due}" is not a valid date (expected YYYY-MM-DD).`, 400);
  }
  if (patch.priority != null && !isTaskPriority(patch.priority)) {
    throw new ApiError(`Priority must be 1, 2 or 3 (got "${patch.priority}").`, 400);
  }

  const db = mockDb.read();
  const block = db.blocks[blockId];
  if (!block || block.type !== "checklist") {
    throw new ApiError(`No checklist item found with id "${blockId}".`, 404);
  }
  db.blocks[blockId] = { ...block, content: applyTaskMeta(block.content, patch) };
  mockDb.write(db);
}
