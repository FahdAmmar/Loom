import { bucketTask, compareTasks, type Task } from "@/lib/tasks";

/** Open tasks that are overdue or due today, most urgent first, at most `limit`. */
export function pickAttentionTasks(tasks: Task[], todayKey: string, limit: number): Task[] {
  return tasks
    .filter((task) => {
      if (task.checked) return false;
      const bucket = bucketTask(task, todayKey);
      return bucket === "overdue" || bucket === "today";
    })
    .sort(compareTasks)
    .slice(0, limit);
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNITS: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: "year", seconds: 365 * DAY },
  { unit: "month", seconds: 30 * DAY },
  { unit: "day", seconds: DAY },
  { unit: "hour", seconds: HOUR },
  { unit: "minute", seconds: MINUTE },
];

/** "5 minutes ago", "yesterday", "منذ ساعتين"; an empty string when `iso` is not a date. */
export function formatRelativeTime(iso: string, now: Date, locale: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";

  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const secondsAgo = Math.max(0, Math.round((now.getTime() - then) / 1000));

  for (const { unit, seconds } of UNITS) {
    if (secondsAgo >= seconds) return formatter.format(-Math.floor(secondsAgo / seconds), unit);
  }
  return formatter.format(0, "second");
}
