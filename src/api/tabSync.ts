/**
 * Keeps two open tabs from silently overwriting each other.
 *
 * Every tab holds the whole database in memory and writes all of it back, so
 * with two tabs the last writer used to win and discard the other's edits.
 * Each commit now carries a revision number (see `_mockDb.ts`). A tab that
 * learns of a higher revision than the one its data is based on is *stale*:
 * it stops writing, and the UI offers to reload or to keep this tab's version.
 *
 * Tabs learn of each other's commits over a `BroadcastChannel`. A browser
 * without one still stays safe, only later: the revision check made by every
 * write catches the conflict at the next save instead of at once.
 */

const CHANNEL_NAME = "loom-db";

interface DbChangedMessage {
  type: "db-changed";
  writerId: string;
  revision: number;
}

function isDbChanged(data: unknown): data is DbChangedMessage {
  if (typeof data !== "object" || data === null) return false;
  const message = data as Partial<DbChangedMessage>;
  return (
    message.type === "db-changed" &&
    typeof message.writerId === "string" &&
    typeof message.revision === "number"
  );
}

const writerId = crypto.randomUUID();
const listeners = new Set<() => void>();

let channel: BroadcastChannel | null = null;
/** The revision this tab's in-memory data is based on. */
let currentRevision = 0;
let stale = false;
let keepHandler: (() => Promise<void>) | null = null;

function notify(): void {
  for (const listener of [...listeners]) listener();
}

function markStale(): void {
  if (stale) return;
  stale = true;
  notify();
}

function closeChannel(): void {
  channel?.close();
  channel = null;
}

function start(revision: number): void {
  closeChannel();
  currentRevision = revision;
  stale = false;
  if (typeof BroadcastChannel === "undefined") return;

  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = ({ data }) => {
    if (isDbChanged(data) && data.writerId !== writerId && data.revision > currentRevision) {
      markStale();
    }
  };
}

export const tabSync = {
  /** Identifies this tab in the messages it sends. */
  writerId,
  /** Begins listening, on the revision found in storage at startup. */
  start,
  revision: () => currentRevision,
  isStale: () => stale,
  markStale,
  /** Called after this tab committed `revision`; tells the other tabs. */
  committed: (revision: number): void => {
    currentRevision = revision;
    const message: DbChangedMessage = { type: "db-changed", writerId, revision };
    channel?.postMessage(message);
  },
  /** Leaves the stale state, now based on `revision` (what storage holds). */
  resume: (revision: number): void => {
    currentRevision = revision;
    stale = false;
    notify();
  },
  /** For `useSyncExternalStore`: the returned function unsubscribes. */
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  /** Registered by `_mockDb.ts`, which owns the data that would be written. */
  setKeepHandler: (handler: (() => Promise<void>) | null): void => {
    keepHandler = handler;
  },
  /** "Keep this tab's version": write this tab's data over the other tab's. */
  keepThisTabsVersion: async (): Promise<void> => {
    await keepHandler?.();
  },
  /** Test-only: back to a tab that has not started. Subscribers stay: the ones that
   * live as long as the app (the editor store) must survive it, and a component
   * removes its own when it unmounts. */
  resetForTests: (): void => {
    closeChannel();
    keepHandler = null;
    currentRevision = 0;
    stale = false;
  },
};
