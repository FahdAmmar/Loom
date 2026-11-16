import { create } from "zustand";

import { DEFAULT_FIND_OPTIONS, type FindMatch, type FindOptions } from "@/lib/findInPage";

interface FindState {
  /** The page whose editor is on screen, or null elsewhere (the browser's own find is then left alone). */
  pageId: string | null;
  isOpen: boolean;
  query: string;
  options: FindOptions;
  /** Every match on the page in reading order; computed from the blocks, never edited by hand. */
  matches: FindMatch[];
  activeIndex: number;
  /** Bumped to ask the find bar to take focus. */
  focusTick: number;
  /** Bumped to ask the page to scroll to the active match; see `requestScroll`. */
  scrollTick: number;

  attachPage: (pageId: string) => void;
  detachPage: () => void;
  open: () => void;
  close: () => void;
  setQuery: (query: string) => void;
  setOptions: (patch: Partial<FindOptions>) => void;
  next: () => void;
  previous: () => void;
  /**
   * Asks the page to scroll to the active match. Called after the matches were recomputed for a
   * new query or option (they are not ready yet when `setQuery` runs); stepping does it itself.
   */
  requestScroll: () => void;
  /** Keeps the current position unless `activeIndex` says otherwise; always clamped to the list. */
  setMatches: (matches: FindMatch[], activeIndex?: number) => void;
}

const NO_MATCHES: FindMatch[] = [];

const initialState = {
  pageId: null,
  isOpen: false,
  query: "",
  options: DEFAULT_FIND_OPTIONS,
  matches: NO_MATCHES,
  activeIndex: 0,
  focusTick: 0,
  scrollTick: 0,
} satisfies Partial<FindState>;

function clampIndex(index: number, length: number): number {
  if (length === 0) return 0;
  return Math.min(Math.max(index, 0), length - 1);
}

export const useFindStore = create<FindState>((set, get) => ({
  ...initialState,

  attachPage: (pageId) => {
    if (get().pageId === pageId) return;
    // A search belongs to one page: moving to another closes it (the query is kept for next time).
    set({ pageId, isOpen: false, matches: NO_MATCHES, activeIndex: 0 });
  },

  detachPage: () => set({ pageId: null, isOpen: false, matches: NO_MATCHES, activeIndex: 0 }),

  open: () => set((s) => ({ isOpen: true, focusTick: s.focusTick + 1 })),

  close: () => set({ isOpen: false, matches: NO_MATCHES, activeIndex: 0 }),

  setQuery: (query) => set({ query, activeIndex: 0 }),

  setOptions: (patch) => set((s) => ({ options: { ...s.options, ...patch }, activeIndex: 0 })),

  next: () =>
    set((s) => {
      if (s.matches.length === 0) return s;
      return {
        activeIndex: (s.activeIndex + 1) % s.matches.length,
        scrollTick: s.scrollTick + 1,
      };
    }),

  previous: () =>
    set((s) => {
      if (s.matches.length === 0) return s;
      const length = s.matches.length;
      return {
        activeIndex: (s.activeIndex - 1 + length) % length,
        scrollTick: s.scrollTick + 1,
      };
    }),

  requestScroll: () => set((s) => ({ scrollTick: s.scrollTick + 1 })),

  setMatches: (matches, activeIndex) =>
    set((s) => ({
      matches: matches.length === 0 ? NO_MATCHES : matches,
      activeIndex: clampIndex(activeIndex ?? s.activeIndex, matches.length),
    })),
}));

export function activeMatch(
  state: Pick<FindState, "matches" | "activeIndex">,
): FindMatch | null {
  return state.matches[state.activeIndex] ?? null;
}

// Grouping the whole list by block once per list (and not once per editor) keeps one search
// across hundreds of mounted editors cheap. Derived data, so it lives in a cache, not in state.
const byBlockCache = new WeakMap<FindMatch[], Map<string, FindMatch[]>>();
const NONE_IN_BLOCK: FindMatch[] = [];

/** The matches inside one block. The same list object comes back for the same inputs. */
export function matchesInBlock(matches: FindMatch[], blockId: string): FindMatch[] {
  let grouped = byBlockCache.get(matches);
  if (!grouped) {
    grouped = new Map();
    for (const match of matches) {
      const list = grouped.get(match.blockId);
      if (list) list.push(match);
      else grouped.set(match.blockId, [match]);
    }
    byBlockCache.set(matches, grouped);
  }
  return grouped.get(blockId) ?? NONE_IN_BLOCK;
}

export function resetFindStore() {
  useFindStore.setState({ ...initialState });
}
