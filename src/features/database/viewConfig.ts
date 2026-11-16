import { z } from "zod";

import "@/zodConfig";
import {
  AGGREGATE_KINDS,
  FILTER_OPERATORS,
  type AggregateKind,
  type TableFilter,
  type TableSort,
} from "@/features/database/tableUtils";
import type { MessageKey } from "@/i18n";

export const VIEW_TYPES = ["table", "board", "calendar", "gallery"] as const;
export type DatabaseViewType = (typeof VIEW_TYPES)[number];

/** The name an unnamed view of each type is shown under. */
export const VIEW_TYPE_LABEL_KEYS = {
  table: "view.table",
  board: "view.board",
  calendar: "view.calendar",
  gallery: "view.gallery",
} as const satisfies Record<DatabaseViewType, MessageKey>;

/** Id of the view an old block (with no stored views) opens with. */
export const DEFAULT_VIEW_ID = "default";

/** How one saved view of a database block looks: its type and its own filters, sort and grouping. */
export interface DatabaseView {
  id: string;
  /** May be empty: the view is then shown under the name of its type. */
  name: string;
  type: DatabaseViewType;
  filters: TableFilter[];
  sort: TableSort | null;
  /** Table views: the column the rows are grouped by. */
  groupKey: string;
  /** Board views: the select property that gives the columns. Empty: the first select property. */
  boardGroupKey: string;
  /** Board and gallery views: the properties shown on each card, next to the title. */
  visibleProperties: string[];
  /** Calendar views: the date property that places each page. Empty: the first date property. */
  dateKey: string;
  /** Table views: the summary shown under each column, by column key. A column not listed shows none. */
  aggregates: Record<string, AggregateKind>;
}

/** The part of a database block's `content` that this file owns; other keys are left alone. */
export interface DatabaseContent {
  views: DatabaseView[];
  activeViewId: string;
}

/** What a view's settings can be changed to; the id and the type never change. */
export type DatabaseViewPatch = Partial<
  Pick<
    DatabaseView,
    | "name"
    | "filters"
    | "sort"
    | "groupKey"
    | "boardGroupKey"
    | "visibleProperties"
    | "dateKey"
    | "aggregates"
  >
>;

const filterSchema = z.object({
  id: z.string().min(1),
  key: z.string(),
  operator: z.enum(FILTER_OPERATORS),
  value: z.string(),
});

const sortSchema = z.object({
  key: z.string().min(1),
  direction: z.enum(["asc", "desc"]),
});

const aggregateKindSchema = z.enum(AGGREGATE_KINDS);

/** Keeps the entries that name a known summary; a damaged one is dropped on its own. */
function readAggregates(raw: unknown): Record<string, AggregateKind> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const aggregates: Record<string, AggregateKind> = {};
  for (const [key, value] of Object.entries(raw)) {
    const kind = aggregateKindSchema.safeParse(value);
    if (kind.success && kind.data !== "none") aggregates[key] = kind.data;
  }
  return aggregates;
}

const viewSchema = z.object({
  id: z.string().min(1),
  name: z.string().catch(""),
  type: z.enum(VIEW_TYPES),
  groupKey: z.string().catch(""),
  boardGroupKey: z.string().catch(""),
  visibleProperties: z.array(z.string()).catch([]),
  dateKey: z.string().catch(""),
});

export function createView(
  id: string,
  type: DatabaseViewType = "table",
  name = "",
): DatabaseView {
  return {
    id,
    name,
    type,
    filters: [],
    sort: null,
    groupKey: "",
    boardGroupKey: "",
    visibleProperties: [],
    dateKey: "",
    aggregates: {},
  };
}

/**
 * Reads the views out of a block's raw `content`. Anything missing or malformed is repaired, never
 * fatal: a block with no views gets one table view, a damaged view is dropped, and a damaged filter
 * inside a good view is dropped on its own. Columns that no longer exist are kept on purpose: the
 * table ignores a filter, sort or grouping on a column it does not have, and the settings work
 * again if the column comes back.
 */
export function readDatabaseContent(content: Record<string, unknown>): DatabaseContent {
  const rawViews = Array.isArray(content.views) ? content.views : [];
  const views: DatabaseView[] = [];

  for (const raw of rawViews) {
    const base = viewSchema.safeParse(raw);
    if (!base.success || views.some((view) => view.id === base.data.id)) continue;
    const record = raw as Record<string, unknown>;
    const rawFilters = Array.isArray(record.filters) ? record.filters : [];
    const sort = sortSchema.safeParse(record.sort);
    views.push({
      ...base.data,
      filters: rawFilters.flatMap((filter) => {
        const parsed = filterSchema.safeParse(filter);
        return parsed.success ? [parsed.data] : [];
      }),
      sort: sort.success ? sort.data : null,
      aggregates: readAggregates(record.aggregates),
    });
  }

  if (views.length === 0) views.push(createView(DEFAULT_VIEW_ID));

  const activeViewId =
    typeof content.activeViewId === "string" &&
    views.some((view) => view.id === content.activeViewId)
      ? content.activeViewId
      : views[0].id;

  return { views, activeViewId };
}

export function getActiveView(config: DatabaseContent): DatabaseView {
  return config.views.find((view) => view.id === config.activeViewId) ?? config.views[0];
}

export function setActiveView(config: DatabaseContent, viewId: string): DatabaseContent {
  if (!config.views.some((view) => view.id === viewId)) return config;
  return { ...config, activeViewId: viewId };
}

export function updateView(
  config: DatabaseContent,
  viewId: string,
  patch: DatabaseViewPatch,
): DatabaseContent {
  return {
    ...config,
    views: config.views.map((view) => (view.id === viewId ? { ...view, ...patch } : view)),
  };
}

/** Adds a view at the end and makes it the one on screen. */
export function addView(config: DatabaseContent, view: DatabaseView): DatabaseContent {
  return { views: [...config.views, view], activeViewId: view.id };
}

/** Puts a copy of a view (with its own settings) right after the original and shows it. */
export function duplicateView(
  config: DatabaseContent,
  viewId: string,
  copyId: string,
  copyName: string,
): DatabaseContent {
  const index = config.views.findIndex((view) => view.id === viewId);
  if (index === -1) return config;
  const original = config.views[index];
  const copy: DatabaseView = {
    ...original,
    id: copyId,
    name: copyName,
    filters: original.filters.map((filter) => ({ ...filter })),
    sort: original.sort ? { ...original.sort } : null,
    visibleProperties: [...original.visibleProperties],
    aggregates: { ...original.aggregates },
  };
  const views = [...config.views.slice(0, index + 1), copy, ...config.views.slice(index + 1)];
  return { views, activeViewId: copy.id };
}

/** Removes a view; the last one is never removed. The neighbour takes over when the shown view goes. */
export function deleteView(config: DatabaseContent, viewId: string): DatabaseContent {
  const index = config.views.findIndex((view) => view.id === viewId);
  if (index === -1 || config.views.length === 1) return config;
  const views = config.views.filter((view) => view.id !== viewId);
  if (config.activeViewId !== viewId) return { ...config, views };
  return { views, activeViewId: views[Math.min(index, views.length - 1)].id };
}

/** `base`, or `base 2`, `base 3`... when a view already has that name (case does not matter). */
export function uniqueViewName(base: string, views: DatabaseView[]): string {
  const taken = new Set(views.map((view) => view.name.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let number = 2;
  while (taken.has(`${base} ${number}`.toLowerCase())) number += 1;
  return `${base} ${number}`;
}
