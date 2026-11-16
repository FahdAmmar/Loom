/**
 * A tiny promise-based wrapper around the native IndexedDB API, scoped to
 * exactly what `_mockDb.ts` needs: get/set/delete one JSON-serializable
 * value by key. No external dependency (e.g. the `idb` package) — three
 * promisified calls around the native callback API is small enough to hand
 * -roll, the same judgment call this codebase already makes elsewhere for
 * similarly contained browser APIs.
 */

const DB_NAME = "loom-db";
const DB_VERSION = 1;
const STORE_NAME = "kv";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = run(tx.objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  return withStore("readonly", (store) => store.get(key));
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  await withStore("readwrite", (store) => store.put(value, key));
}

export async function idbDelete(key: string): Promise<void> {
  await withStore("readwrite", (store) => store.delete(key));
}

/** Reads several keys in one read-only transaction, so the values are a
 * consistent snapshot. The result is in the order the keys were asked for;
 * a missing key gives `undefined`. */
export async function idbGetMany<T = unknown>(
  keys: readonly string[],
): Promise<(T | undefined)[]> {
  const db = await openDatabase();
  try {
    return await new Promise<(T | undefined)[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const requests = keys.map((key) => store.get(key) as IDBRequest<T | undefined>);
      tx.oncomplete = () => resolve(requests.map((request) => request.result));
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export interface CommitResult {
  ok: boolean;
  /** The guard's value afterwards: `expected + 1` on success, whatever another writer left otherwise. */
  current: number;
}

/**
 * Writes `entries` only if the number stored under `guardKey` is still
 * `expected` (a missing guard counts as 0), and bumps the guard in the same
 * transaction. Check and write are one atomic step — IndexedDB runs read-write
 * transactions on a store one at a time, across tabs as well — so of two tabs
 * that both started from revision N, exactly one commits.
 */
export async function idbCommitIfRevision(
  guardKey: string,
  expected: number,
  entries: Readonly<Record<string, unknown>>,
): Promise<CommitResult> {
  const db = await openDatabase();
  try {
    return await new Promise<CommitResult>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      let result: CommitResult = { ok: false, current: expected };

      const read = store.get(guardKey);
      read.onsuccess = () => {
        const stored = typeof read.result === "number" ? read.result : 0;
        if (stored !== expected) {
          result = { ok: false, current: stored };
          return;
        }
        for (const [key, value] of Object.entries(entries)) store.put(value, key);
        store.put(expected + 1, guardKey);
        result = { ok: true, current: expected + 1 };
      };
      // Resolve on `complete`, not on the last request: only then is the commit durable.
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
