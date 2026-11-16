import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SplitViewState {
  /** The page shown read-only beside the main one, or `null` when there is no second pane. */
  pageId: string | null;
  open: (pageId: string) => void;
  close: () => void;
}

/** The pane layout is a per-device preference, like the tabs. */
export const useSplitViewStore = create<SplitViewState>()(
  persist(
    (set) => ({
      pageId: null,
      open: (pageId) => set({ pageId }),
      close: () => set({ pageId: null }),
    }),
    {
      name: "loom-split-view",
      partialize: (s) => ({ pageId: s.pageId }),
      merge: (persisted, current) => ({
        ...current,
        pageId:
          typeof persisted === "object" &&
          persisted !== null &&
          "pageId" in persisted &&
          typeof persisted.pageId === "string" &&
          persisted.pageId !== ""
            ? persisted.pageId
            : null,
      }),
    },
  ),
);
