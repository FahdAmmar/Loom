import { arrayMove } from "@/lib/utils";

/** A tab holds only a route, never page content. */
export interface Tab {
  id: string;
  path: string;
}

export interface TabsState {
  tabs: Tab[];
  /**
   * Always derived from the URL (see `reconcileTabs`), never set by a click: activating a tab is a
   * navigation. `null` while the screen on show belongs to no tab.
   */
  activeTabId: string | null;
}

export type TabScreen =
  "home" | "graph" | "tasks" | "tags" | "templates" | "trash" | "settings";

export type TabRoute = { kind: "page"; pageId: string } | { kind: "screen"; screen: TabScreen };

/** Enough for any real use; stops a held-down modifier click from growing storage without bound. */
export const MAX_TABS = 20;

const FLAT_SCREENS = new Set(["graph", "tasks", "templates", "trash"]);

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Drops empty segments, so `/w/default/` and `/w/default` are the same tab. */
export function normalizeTabPath(path: string): string {
  const pathname = path.split(/[?#]/)[0] ?? "";
  return `/${pathname.split("/").filter(Boolean).join("/")}`;
}

/** What a path leads to, or `null` for anything that cannot be a tab (a 404, `/`). */
export function parseTabPath(path: string): TabRoute | null {
  const segments = normalizeTabPath(path).split("/").filter(Boolean);
  if (segments[0] === "settings") {
    return segments.length <= 2 ? { kind: "screen", screen: "settings" } : null;
  }
  if (segments[0] !== "w" || !segments[1]) return null;

  const [section, id, ...extra] = segments.slice(2);
  if (section === undefined) return { kind: "screen", screen: "home" };
  if (section === "p") {
    return id && extra.length === 0 ? { kind: "page", pageId: safeDecode(id) } : null;
  }
  if (section === "tags") {
    return extra.length === 0 ? { kind: "screen", screen: "tags" } : null;
  }
  if (FLAT_SCREENS.has(section) && id === undefined) {
    return { kind: "screen", screen: section as TabScreen };
  }
  return null;
}

/** The page a tab path shows, or `null` for a screen. */
export function pageIdOfPath(path: string): string | null {
  const route = parseTabPath(path);
  return route?.kind === "page" ? route.pageId : null;
}

function withCap(tabs: Tab[], keepId: string): Tab[] {
  let result = tabs;
  while (result.length > MAX_TABS) {
    const oldest = result.findIndex((tab) => tab.id !== keepId);
    result = result.filter((_, index) => index !== oldest);
  }
  return result;
}

/** Keeps only well-formed, distinct tabs from whatever storage handed back. */
export function sanitizeTabs(value: unknown): Tab[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const paths = new Set<string>();
  const tabs: Tab[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const { id, path } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof path !== "string" || id === "") continue;
    const normalized = normalizeTabPath(path);
    if (parseTabPath(normalized) === null) continue;
    if (ids.has(id) || paths.has(normalized)) continue;
    ids.add(id);
    paths.add(normalized);
    tabs.push({ id, path: normalized });
  }
  return tabs.slice(0, MAX_TABS);
}

/** Adds a tab for `path` after the others; one that already exists is left alone. Never activates. */
export function addTab(state: TabsState, path: string, createId: () => string): TabsState {
  const normalized = normalizeTabPath(path);
  if (parseTabPath(normalized) === null) return state;
  if (state.tabs.some((tab) => tab.path === normalized)) return state;
  const created: Tab = { id: createId(), path: normalized };
  return { ...state, tabs: withCap([...state.tabs, created], state.activeTabId ?? created.id) };
}

export interface CloseTabResult {
  state: TabsState;
  /** The closed tab was the one on screen, so the caller must navigate somewhere else. */
  wasActive: boolean;
  /** Where to go when `wasActive`: the tab that took its place, or `null` when none is left. */
  neighborPath: string | null;
}

function neighborOf(survivors: Tab[], closedIndex: number): Tab | undefined {
  return survivors[closedIndex] ?? survivors[closedIndex - 1];
}

export function removeTab(state: TabsState, id: string): CloseTabResult {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index === -1) return { state, wasActive: false, neighborPath: null };
  const survivors = state.tabs.filter((tab) => tab.id !== id);
  const wasActive = state.activeTabId === id;
  return {
    state: { tabs: survivors, activeTabId: wasActive ? null : state.activeTabId },
    wasActive,
    neighborPath: wasActive ? (neighborOf(survivors, index)?.path ?? null) : null,
  };
}

export function moveTab(state: TabsState, from: number, to: number): TabsState {
  const last = state.tabs.length - 1;
  if (from === to || from < 0 || to < 0 || from > last || to > last) return state;
  return { ...state, tabs: arrayMove(state.tabs, from, to) };
}

export interface ReconcileOptions {
  /** The route on screen. */
  pathname: string;
  /** `null` while the page list is still loading: no tab is closed on guesswork. */
  isLivePage: ((pageId: string) => boolean) | null;
  homePath: string;
  createId: () => string;
}

export interface ReconcileResult {
  state: TabsState;
  /** Set when the page on screen just vanished with its tab: go here instead. */
  redirectTo: string | null;
}

/**
 * Brings the tabs in line with the URL and the live pages. The URL is the source of truth:
 *
 * - tabs whose page no longer exists are closed;
 * - a route that has a tab makes that tab the active one;
 * - a route with no tab replaces the active tab's route (navigating inside a tab), or, when no tab
 *   is active, becomes a new tab;
 * - a route that cannot be a tab (404, a page that does not exist) leaves no tab active.
 */
export function reconcileTabs(state: TabsState, options: ReconcileOptions): ReconcileResult {
  const path = normalizeTabPath(options.pathname);
  const route = parseTabPath(path);
  const { isLivePage } = options;
  const isDead = (tabRoute: TabRoute | null) =>
    isLivePage !== null && tabRoute?.kind === "page" && !isLivePage(tabRoute.pageId);

  const survivors: Tab[] = [];
  let survivorsBeforeCurrent = -1;
  for (const tab of state.tabs) {
    if (!isDead(parseTabPath(tab.path))) {
      survivors.push(tab);
    } else if (tab.path === path) {
      survivorsBeforeCurrent = survivors.length;
    }
  }

  if (route === null || isDead(route)) {
    const neighbor =
      survivorsBeforeCurrent === -1 ? undefined : neighborOf(survivors, survivorsBeforeCurrent);
    const redirectTo =
      survivorsBeforeCurrent === -1 ? null : (neighbor?.path ?? options.homePath);
    return { state: { tabs: survivors, activeTabId: null }, redirectTo };
  }

  const existing = survivors.find((tab) => tab.path === path);
  // Until the pages are known, a page route that has no tab yet is not turned into one: it might
  // be a page that does not exist, and the tab would then be closed again under the reader.
  if (!existing && isLivePage === null && route.kind === "page") {
    return { state, redirectTo: null };
  }
  if (existing) {
    const unchanged =
      survivors.length === state.tabs.length && state.activeTabId === existing.id;
    return {
      state: unchanged ? state : { tabs: survivors, activeTabId: existing.id },
      redirectTo: null,
    };
  }

  const active = survivors.find((tab) => tab.id === state.activeTabId);
  if (active) {
    const tabs = survivors.map((tab) => (tab.id === active.id ? { ...tab, path } : tab));
    return { state: { tabs, activeTabId: active.id }, redirectTo: null };
  }

  const created: Tab = { id: options.createId(), path };
  return {
    state: { tabs: withCap([...survivors, created], created.id), activeTabId: created.id },
    redirectTo: null,
  };
}

/** The tab `delta` steps from the active one, wrapping around; `null` with fewer than two tabs. */
export function adjacentTab(state: TabsState, delta: 1 | -1): Tab | null {
  const count = state.tabs.length;
  if (count < 2) return null;
  const current = state.tabs.findIndex((tab) => tab.id === state.activeTabId);
  const from = current === -1 ? (delta === 1 ? -1 : 0) : current;
  return state.tabs[(from + delta + count) % count] ?? null;
}

/** Alt+1 … Alt+8 pick that tab; Alt+9 picks the last one (as browsers do). */
export function tabIndexForDigit(code: string, tabCount: number): number | null {
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  if (!match || tabCount === 0) return null;
  const digit = Number(match[1]);
  const index = digit === 9 ? tabCount - 1 : digit - 1;
  return index < tabCount ? index : null;
}

/** Where focus goes inside the tab list; `null` for a key the list does not handle. */
export function nextFocusIndex(
  current: number,
  count: number,
  key: string,
  isRtl: boolean,
): number | null {
  if (count === 0) return null;
  const forward = isRtl ? "ArrowLeft" : "ArrowRight";
  const backward = isRtl ? "ArrowRight" : "ArrowLeft";
  if (key === forward) return (current + 1) % count;
  if (key === backward) return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** Alt+Shift+arrow moves the focused tab one place along the screen; `null` at either end. */
export function moveTargetIndex(
  current: number,
  count: number,
  key: string,
  isRtl: boolean,
): number | null {
  const forward = isRtl ? "ArrowLeft" : "ArrowRight";
  const backward = isRtl ? "ArrowRight" : "ArrowLeft";
  const target = key === forward ? current + 1 : key === backward ? current - 1 : -1;
  return target >= 0 && target < count ? target : null;
}

/** A click that asks for another tab: middle button, or ⌘ / Ctrl with the main button. */
export function opensInNewTab(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
}): boolean {
  return event.button === 1 || (event.button === 0 && (event.metaKey || event.ctrlKey));
}
