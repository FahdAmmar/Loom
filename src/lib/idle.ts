/**
 * Runs `task` once the browser has nothing better to do, so warm-up work never competes with
 * the first paint or with typing. Safari has no `requestIdleCallback`, so a short timer stands in.
 * Returns a function that cancels the task if it has not run yet.
 */
export function runWhenIdle(task: () => void, timeoutMs = 2000): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(task, { timeout: timeoutMs });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, 300);
  return () => window.clearTimeout(id);
}

interface NetworkInformationLike {
  saveData?: boolean;
}

/** True when the person asked their browser to save data; speculative downloads are skipped then. */
export function prefersSavedData(): boolean {
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike })
    .connection;
  return connection?.saveData === true;
}
