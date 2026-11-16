import { create } from "zustand";
import { persist } from "zustand/middleware";

import {
  addTab,
  moveTab,
  reconcileTabs,
  removeTab,
  sanitizeTabs,
  type CloseTabResult,
  type ReconcileOptions,
  type Tab,
} from "@/lib/tabs";

interface TabsState {
  tabs: Tab[];
  /** Follows the URL; see `reconcileTabs`. Not persisted. */
  activeTabId: string | null;

  /** Adds a tab for the route without showing it. Showing a tab is a navigation. */
  openTab: (path: string) => void;
  closeTab: (id: string) => CloseTabResult;
  reorderTab: (from: number, to: number) => void;
  /** Resolves to the route to go to when the page on screen vanished with its tab. */
  reconcile: (options: Omit<ReconcileOptions, "createId">) => string | null;
}

function isSameTabs(a: Tab[], b: Tab[]): boolean {
  return a.length === b.length && a.every((tab, index) => tab === b[index]);
}

function createTabId(): string {
  return `tab-${crypto.randomUUID()}`;
}

/** Open tabs live on this device only, like the other light UI preferences. */
export const useTabsStore = create<TabsState>()(
  persist(
    (set, get) => ({
      tabs: [],
      activeTabId: null,

      openTab: (path) => set((s) => addTab(s, path, createTabId)),

      closeTab: (id) => {
        const result = removeTab(get(), id);
        set(result.state);
        return result;
      },

      reorderTab: (from, to) => set((s) => moveTab(s, from, to)),

      reconcile: (options) => {
        const { state, redirectTo } = reconcileTabs(get(), {
          ...options,
          createId: createTabId,
        });
        const current = get();
        if (
          !isSameTabs(state.tabs, current.tabs) ||
          state.activeTabId !== current.activeTabId
        ) {
          set(state);
        }
        return redirectTo;
      },
    }),
    {
      name: "loom-tabs",
      partialize: (s) => ({ tabs: s.tabs }),
      // Stored data can be old or damaged; keep only well-formed tabs.
      merge: (persisted, current) => ({
        ...current,
        tabs:
          typeof persisted === "object" && persisted !== null && "tabs" in persisted
            ? sanitizeTabs(persisted.tabs)
            : [],
      }),
    },
  ),
);
