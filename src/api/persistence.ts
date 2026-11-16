import { mockDb } from "@/api/_mockDb";

/**
 * Whether the device is accepting saves. The database keeps every edit in memory first,
 * so when storage refuses a write (quota exceeded, blocked) the app keeps working —
 * and this is how the UI learns that a reload would lose what could not be saved.
 * Shaped for `useSyncExternalStore`, like `tabSync`.
 */
export const persistence = {
  /** True while the latest attempt to save to this device has failed. */
  saveFailed: (): boolean => mockDb.persistFailed(),
  /** Calls `listener` whenever saving starts or stops failing; returns the unsubscribe. */
  subscribe: (listener: () => void): (() => void) => mockDb.onPersistError(() => listener()),
  /** Tries to save the current data again, without needing another edit. */
  retrySave: (): void => mockDb.retryPersist(),
};
