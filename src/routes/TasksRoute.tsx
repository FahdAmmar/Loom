import { CheckSquare } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Link } from "react-router";

import { todayDateKey } from "@/api/dailyNotes";
import * as tasksApi from "@/api/tasks";
import { EmptyState } from "@/components/EmptyState";
import { TaskMetaControls } from "@/components/TaskMetaControls";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import type { MessageKey } from "@/i18n";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useT } from "@/i18n/useT";
import {
  countOpenByBucket,
  filterTasks,
  groupTasksByDue,
  groupTasksByPage,
  type Task,
  type TaskBucket,
  type TaskDueGroup,
  type TaskFilter,
  type TaskMetaPatch,
} from "@/lib/tasks";
import { WORKSPACE_ID } from "@/lib/workspace";

type TaskGrouping = "page" | "due";

const STATUS_FILTERS: { value: TaskFilter; labelKey: MessageKey }[] = [
  { value: "open", labelKey: "tasks.open" },
  { value: "done", labelKey: "tasks.done" },
  { value: "all", labelKey: "tasks.all" },
];

const DATE_FILTERS: { value: TaskBucket; labelKey: MessageKey }[] = [
  { value: "overdue", labelKey: "tasks.overdue" },
  { value: "today", labelKey: "tasks.today" },
  { value: "upcoming", labelKey: "tasks.upcoming" },
  { value: "none", labelKey: "tasks.noDate" },
];

const GROUPINGS: { value: TaskGrouping; labelKey: MessageKey }[] = [
  { value: "page", labelKey: "tasks.groupPage" },
  { value: "due", labelKey: "tasks.groupDue" },
];

const DUE_GROUP_LABEL_KEYS: Record<TaskDueGroup["key"], MessageKey> = {
  overdue: "tasks.overdue",
  today: "tasks.today",
  upcoming: "tasks.upcoming",
  none: "tasks.noDate",
  done: "tasks.done",
};

interface TaskRowProps {
  task: Task;
  todayKey: string;
  /** Grouped by date, a task's page is no longer the heading above it, so each row names it. */
  showPage: boolean;
  onToggle: (task: Task) => void;
  onMetaChange: (task: Task, patch: TaskMetaPatch) => void;
}

function TaskRow({ task, todayKey, showPage, onToggle, onMetaChange }: TaskRowProps) {
  const t = useT();
  return (
    <li className="hover:bg-accent flex flex-wrap items-start gap-x-3 gap-y-1 rounded-md px-2 py-1.5 text-sm">
      <div className="min-w-48 flex-1">
        <label className="flex cursor-pointer items-start gap-2.5">
          <input
            type="checkbox"
            checked={task.checked}
            onChange={() => onToggle(task)}
            className="accent-brand-mint mt-0.5 size-4 shrink-0"
          />
          <span
            dir="auto"
            className={task.checked ? "text-text-faint line-through" : undefined}
          >
            {task.text}
          </span>
        </label>
        {showPage && (
          <Link
            viewTransition
            to={`/w/${WORKSPACE_ID}/p/${task.pageId}`}
            className="text-muted-foreground ms-6.5 block w-fit text-xs hover:underline"
          >
            {task.pageTitle || t("tasks.untitled")}
          </Link>
        )}
      </div>
      <TaskMetaControls
        due={task.due}
        priority={task.priority}
        checked={task.checked}
        todayKey={todayKey}
        onChange={(patch) => onMetaChange(task, patch)}
      />
    </li>
  );
}

export function TasksRoute() {
  const t = useT();
  useDocumentTitle(t("nav.tasks"));
  const { toast } = useToast();
  const groupLabelId = useId();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [filter, setFilter] = useState<TaskFilter>("open");
  const [grouping, setGrouping] = useState<TaskGrouping>("page");

  useEffect(() => {
    tasksApi
      .listTasks(WORKSPACE_ID)
      .then(setTasks)
      .catch(() => toast(t("tasks.loadFailed"), "error"));
    // Load once on mount; `toast` and `t` are stable enough for a one-off fetch.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function patchTask(blockId: string, patch: Partial<Task>) {
    setTasks(
      (prev) =>
        prev?.map((item) => (item.blockId === blockId ? { ...item, ...patch } : item)) ?? null,
    );
  }

  async function handleToggle(task: Task) {
    const checked = !task.checked;
    patchTask(task.blockId, { checked });
    try {
      await tasksApi.setTaskChecked(task.blockId, checked);
    } catch {
      patchTask(task.blockId, { checked: task.checked });
      toast(t("tasks.updateFailed"), "error");
    }
  }

  async function handleMetaChange(task: Task, patch: TaskMetaPatch) {
    // Only the fields being changed are put back if saving fails.
    const previous: Partial<Task> = {};
    if (patch.due !== undefined) previous.due = task.due;
    if (patch.priority !== undefined) previous.priority = task.priority;

    patchTask(task.blockId, patch);
    try {
      await tasksApi.setTaskMeta(task.blockId, patch);
    } catch {
      patchTask(task.blockId, previous);
      toast(t("tasks.updateFailed"), "error");
    }
  }

  if (tasks === null) {
    return <p className="text-muted-foreground px-6 py-10 text-sm">{t("tasks.loading")}</p>;
  }

  const todayKey = todayDateKey();
  const visibleTasks = filterTasks(tasks, filter, todayKey);
  const openCount = tasks.filter((task) => !task.checked).length;
  const bucketCounts = countOpenByBucket(tasks, todayKey);
  const isDateFilter = DATE_FILTERS.some((item) => item.value === filter);

  function renderRows(list: Task[], showPage: boolean) {
    return (
      <ul className="mt-2 flex flex-col gap-1">
        {list.map((task) => (
          <TaskRow
            key={task.blockId}
            task={task}
            todayKey={todayKey}
            showPage={showPage}
            onToggle={handleToggle}
            onMetaChange={handleMetaChange}
          />
        ))}
      </ul>
    );
  }

  const pageGroups = grouping === "page" ? groupTasksByPage(visibleTasks) : [];
  const dueGroups = grouping === "due" ? groupTasksByDue(visibleTasks, todayKey) : [];
  const isEmpty = visibleTasks.length === 0;

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-xl font-semibold">{t("tasks.title")}</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        {t("tasks.summary", { open: openCount, total: tasks.length })}
      </p>

      <fieldset
        className="mt-5 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0"
        aria-label={t("tasks.filter")}
      >
        {STATUS_FILTERS.map(({ value, labelKey }) => (
          <Button
            key={value}
            type="button"
            size="sm"
            aria-pressed={filter === value}
            variant={filter === value ? "default" : "outline"}
            onClick={() => setFilter(value)}
          >
            {t(labelKey)}
          </Button>
        ))}
        <span aria-hidden="true" className="bg-border mx-1 h-5 w-px" />
        {DATE_FILTERS.map(({ value, labelKey }) => (
          <Button
            key={value}
            type="button"
            size="sm"
            aria-pressed={filter === value}
            variant={filter === value ? "default" : "outline"}
            onClick={() => setFilter(value)}
          >
            {t(labelKey)}
            <span className="tabular-nums opacity-80">{bucketCounts[value]}</span>
          </Button>
        ))}
      </fieldset>

      <fieldset
        aria-labelledby={groupLabelId}
        className="mt-3 flex min-w-0 items-center gap-2 border-0 p-0"
      >
        <span id={groupLabelId} className="text-muted-foreground text-sm">
          {t("tasks.groupBy")}
        </span>
        {GROUPINGS.map(({ value, labelKey }) => (
          <Button
            key={value}
            type="button"
            size="sm"
            aria-pressed={grouping === value}
            variant={grouping === value ? "default" : "outline"}
            onClick={() => setGrouping(value)}
          >
            {t(labelKey)}
          </Button>
        ))}
      </fieldset>

      {isEmpty ? (
        <EmptyState
          icon={<CheckSquare className="size-5" />}
          title={t(
            isDateFilter
              ? "tasks.noMatch"
              : filter === "done"
                ? "tasks.emptyDone"
                : "tasks.emptyOpen",
          )}
          description={t("tasks.emptyHint")}
        />
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {pageGroups.map((group) => (
            <section key={group.pageId} aria-label={group.pageTitle}>
              <h2 className="text-sm font-medium">
                <Link
                  viewTransition
                  to={`/w/${WORKSPACE_ID}/p/${group.pageId}`}
                  className="hover:underline"
                >
                  {group.pageTitle || t("tasks.untitled")}
                </Link>
              </h2>
              {renderRows(group.tasks, false)}
            </section>
          ))}
          {dueGroups.map((group) => (
            <section key={group.key} aria-label={t(DUE_GROUP_LABEL_KEYS[group.key])}>
              <h2 className="text-sm font-medium">{t(DUE_GROUP_LABEL_KEYS[group.key])}</h2>
              {renderRows(group.tasks, true)}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
