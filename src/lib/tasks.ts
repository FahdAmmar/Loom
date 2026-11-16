import { extractPlainText } from "@/lib/blocks";
import { isValidDateKey } from "@/lib/dateKey";
import type { Block, Page } from "@/types/entities";

export const TASK_PRIORITIES = [1, 2, 3] as const;
/** 1 is the most urgent. */
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export function isTaskPriority(value: unknown): value is TaskPriority {
  return TASK_PRIORITIES.some((priority) => priority === value);
}

export interface Task {
  blockId: string;
  pageId: string;
  pageTitle: string;
  text: string;
  checked: boolean;
  /** "YYYY-MM-DD" in local time, or null. */
  due: string | null;
  priority: TaskPriority | null;
}

/** A change to a task's due date or priority; `null` removes the value. */
export interface TaskMetaPatch {
  due?: string | null;
  priority?: TaskPriority | null;
}

/** Where an open task stands against today's date. `none` means it has no due date. */
export type TaskBucket = "overdue" | "today" | "upcoming" | "none";

/** The status filters plus one filter per date bucket (open tasks only). */
export type TaskFilter = "open" | "done" | "all" | TaskBucket;

export interface TaskGroup {
  pageId: string;
  pageTitle: string;
  tasks: Task[];
}

export interface TaskDueGroup {
  key: TaskBucket | "done";
  tasks: Task[];
}

const DUE_GROUP_ORDER: TaskDueGroup["key"][] = ["overdue", "today", "upcoming", "none", "done"];

/** Every non-empty checklist item on a live (not trashed) page, in page then block order. */
export function collectTasks(blocks: Block[], pagesById: Record<string, Page>): Task[] {
  const tasks: Task[] = [];
  for (const block of blocks) {
    if (block.type !== "checklist") continue;
    const page = pagesById[block.pageId];
    if (!page || page.deletedAt) continue;
    const text = extractPlainText(block);
    if (!text) continue;
    const { due, priority } = block.content;
    tasks.push({
      blockId: block.id,
      pageId: page.id,
      pageTitle: page.title,
      text,
      checked: block.content.checked === true,
      // Stored content can come from an old backup or another tool, so bad values are ignored.
      due: isValidDateKey(due) ? due : null,
      priority: isTaskPriority(priority) ? priority : null,
    });
  }
  return tasks;
}

/**
 * Both keys are "YYYY-MM-DD", which sorts the same as the dates themselves, so no Date
 * objects are needed. `todayKey` is passed in so the result never depends on the clock.
 */
export function bucketTask(task: Pick<Task, "due">, todayKey: string): TaskBucket {
  if (task.due === null) return "none";
  if (task.due < todayKey) return "overdue";
  if (task.due === todayKey) return "today";
  return "upcoming";
}

export function filterTasks(tasks: Task[], filter: TaskFilter, todayKey: string): Task[] {
  if (filter === "open") return tasks.filter((t) => !t.checked);
  if (filter === "done") return tasks.filter((t) => t.checked);
  if (filter === "all") return tasks;
  return tasks.filter((t) => !t.checked && bucketTask(t, todayKey) === filter);
}

export function countOpenByBucket(tasks: Task[], todayKey: string): Record<TaskBucket, number> {
  const counts: Record<TaskBucket, number> = { overdue: 0, today: 0, upcoming: 0, none: 0 };
  for (const task of tasks) {
    if (!task.checked) counts[bucketTask(task, todayKey)] += 1;
  }
  return counts;
}

/** Earliest due date first, then the most urgent priority; tasks without either come last. */
export function compareTasks(a: Task, b: Task): number {
  if (a.due !== b.due) {
    if (a.due === null) return 1;
    if (b.due === null) return -1;
    return a.due < b.due ? -1 : 1;
  }
  if (a.priority !== b.priority) {
    if (a.priority === null) return 1;
    if (b.priority === null) return -1;
    return a.priority - b.priority;
  }
  return 0;
}

/** Groups by page, pages ordered by title and tasks keeping their original order. */
export function groupTasksByPage(tasks: Task[]): TaskGroup[] {
  const groups = new Map<string, TaskGroup>();
  for (const task of tasks) {
    const group = groups.get(task.pageId) ?? {
      pageId: task.pageId,
      pageTitle: task.pageTitle,
      tasks: [],
    };
    group.tasks.push(task);
    groups.set(task.pageId, group);
  }
  return [...groups.values()].sort((a, b) => a.pageTitle.localeCompare(b.pageTitle));
}

/** Groups in urgency order (overdue, today, upcoming, no date, done); empty groups are left out. */
export function groupTasksByDue(tasks: Task[], todayKey: string): TaskDueGroup[] {
  const groups = new Map<TaskDueGroup["key"], Task[]>();
  for (const task of tasks) {
    const key = task.checked ? "done" : bucketTask(task, todayKey);
    const members = groups.get(key) ?? [];
    members.push(task);
    groups.set(key, members);
  }
  return DUE_GROUP_ORDER.flatMap((key) => {
    const members = groups.get(key);
    return members ? [{ key, tasks: [...members].sort(compareTasks) }] : [];
  });
}

/**
 * New block content with the patch applied. A `null` value deletes the key, so a cleared date
 * leaves no `due: null` behind in storage, and every other key (html, checked) is kept.
 */
export function applyTaskMeta(
  content: Block["content"],
  patch: TaskMetaPatch,
): Block["content"] {
  const next: Block["content"] = { ...content };
  for (const key of ["due", "priority"] as const) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next;
}
