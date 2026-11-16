import { useEffect, useState } from "react";
import { Link } from "react-router";

import { todayDateKey } from "@/api/dailyNotes";
import { listTasks } from "@/api/tasks";
import { tabLinkProps } from "@/hooks/tabLinkProps";
import { HomeSection } from "@/features/workspace/components/HomeSection";
import { useT } from "@/i18n/useT";
import { pickAttentionTasks } from "@/lib/home";
import { bucketTask, type Task } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const MAX_TASKS = 5;

type TasksState =
  { status: "loading" } | { status: "error" } | { status: "ready"; tasks: Task[] };

interface HomeTasksProps {
  workspaceId: string;
}

export function HomeTasks({ workspaceId }: HomeTasksProps) {
  const t = useT();
  const [state, setState] = useState<TasksState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    listTasks(workspaceId).then(
      (tasks) => {
        if (!cancelled) setState({ status: "ready", tasks });
      },
      () => {
        if (!cancelled) setState({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const todayKey = todayDateKey();
  const attention =
    state.status === "ready" ? pickAttentionTasks(state.tasks, todayKey, MAX_TASKS) : [];

  // Nothing to act on: the section stays out of the way instead of showing an empty box.
  if (state.status === "ready" && attention.length === 0) return null;

  return (
    <HomeSection
      id="home-attention"
      title={t("home.attention")}
      action={
        <Link
          viewTransition
          to={`/w/${workspaceId}/tasks`}
          className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
        >
          {t("home.allTasks")}
        </Link>
      }
    >
      {state.status === "loading" && (
        <output aria-label={t("home.tasksLoading")} className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-muted h-12 animate-pulse rounded-xl" />
          ))}
        </output>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-destructive text-sm">
          {t("home.tasksError")}
        </p>
      )}
      {state.status === "ready" && (
        <ul className="flex flex-col gap-2">
          {attention.map((task) => {
            const path = `/w/${workspaceId}/p/${task.pageId}`;
            const isOverdue = bucketTask(task, todayKey) === "overdue";
            return (
              <li key={task.blockId}>
                <Link
                  viewTransition
                  to={path}
                  {...tabLinkProps(path)}
                  className="border-border bg-card hover:bg-accent flex min-w-0 items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors"
                >
                  <span className="flex min-w-0 flex-col">
                    <span dir="auto" className="text-foreground truncate text-sm font-medium">
                      {task.text}
                    </span>
                    <span dir="auto" className="text-text-faint truncate text-xs">
                      {task.pageTitle || t("common.untitled")}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                      isOverdue
                        ? "bg-destructive/10 text-destructive"
                        : "bg-brand-gold/15 text-brand-gold-ink",
                    )}
                  >
                    {isOverdue ? t("tasks.overdue") : t("tasks.today")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </HomeSection>
  );
}
