import { beforeEach, vi } from "vitest";

import "@testing-library/jest-dom/vitest";
// jsdom doesn't implement IndexedDB — polyfill it so the mock DB's real
// persistence path (not just its in-memory cache) actually runs in tests.
import "fake-indexeddb/auto";

import { mockDb } from "@/api/_mockDb";
import { loadLocale } from "@/i18n";
import { tabSync } from "@/api/tabSync";
import { FakeBroadcastChannel } from "@/test/fakeBroadcastChannel";

/**
 * Node 25+ ships an experimental `localStorage` global that shadows jsdom's
 * and is `undefined` without --localstorage-file. vite.config.ts turns it off
 * for the workers, so jsdom normally supplies a real Storage here. This shim
 * is only a safety net for a run that bypasses that config (an IDE runner, a
 * different Node flag set): `initDb()` reads the legacy pre-IndexedDB key
 * through `localStorage`, so provide a minimal in-memory Storage when none exists.
 */
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  const shim: Storage = {
    get length() {
      return store.size;
    },
    key: (index: number) => [...store.keys()][index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: shim,
    configurable: true,
    writable: true,
  });
}

// The mock API layer simulates real network latency (networkDelay) so the
// app's loading states get exercised honestly during manual use. Tests care
// about behavior, not about waiting out that latency — mock just this one
// export, keep everything else in the module real.
vi.mock("@/api/_mockDb", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/_mockDb")>();
  return { ...actual, networkDelay: () => Promise.resolve() };
});

// Node's own BroadcastChannel is ref'd (it can keep a test worker alive) and
// asynchronous; tabSync only needs the browser API's shape.
Object.defineProperty(globalThis, "BroadcastChannel", {
  value: FakeBroadcastChannel,
  configurable: true,
  writable: true,
});

// Arabic is fetched on demand in the app; tests that switch to RTL need it ready up front.
await loadLocale("ar");

// Every test starts from a fresh, isolated in-memory database — mirrors
// what clearing localStorage did before the IndexedDB migration.
beforeEach(() => {
  FakeBroadcastChannel.closeAll();
  tabSync.resetForTests();
  mockDb.resetForTests();
});
