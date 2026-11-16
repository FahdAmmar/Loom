import { isEmptyPropertyValue } from "@/lib/properties";
import type { Page, PageProperty, PagePropertyType } from "@/types/entities";

export interface DerivedColumn {
  key: string;
  type: PagePropertyType;
}

/**
 * A table view's columns aren't a stored schema — each child page's
 * properties are created independently (see the feature README) — so the
 * columns are the union of every distinct property key seen across a set
 * of pages, sorted alphabetically for a stable order. If the same key
 * shows up with two different types on different pages, whichever
 * property record was encountered first wins; this is a known, documented
 * edge case of not having a real shared schema.
 */
export function deriveTableColumns(properties: PageProperty[]): DerivedColumn[] {
  const columnByKey = new Map<string, DerivedColumn>();
  for (const property of properties) {
    if (!columnByKey.has(property.key)) {
      columnByKey.set(property.key, { key: property.key, type: property.type });
    }
  }
  return [...columnByKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** A multi-select sorts and groups by its first choice; an empty list is no value at all. */
function singleValue(value: PageProperty["value"] | undefined): PageProperty["value"] {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/**
 * Ascending comparator across every property value type: numbers compare
 * numerically, checkboxes compare as 0/1, and everything else (text,
 * select, and ISO "YYYY-MM-DD" dates, which sort correctly as plain
 * strings) compares alphabetically. A multi-select stands for its first choice.
 * `null`/missing values always sort last, in either direction.
 */
export function comparePropertyValues(
  a: PageProperty["value"],
  b: PageProperty["value"],
): number {
  a = singleValue(a);
  b = singleValue(b);
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b));
}

/**
 * Sorts pages by one column's value, looking each page's value up from
 * the flat `properties` list. Pages with no value for that column always
 * sort last, in either direction — they're set aside and appended after
 * sorting the rest, rather than sorted in and then flipped by a blanket
 * `.reverse()` for "desc" (which would incorrectly push them to the top).
 */
export function sortPagesByColumn(
  pages: Page[],
  properties: PageProperty[],
  column: DerivedColumn,
  direction: "asc" | "desc",
): Page[] {
  const valueByPageId = new Map<string, PageProperty["value"]>(
    properties.filter((p) => p.key === column.key).map((p) => [p.pageId, p.value]),
  );

  const withValue: Page[] = [];
  const withoutValue: Page[] = [];
  for (const page of pages) {
    (singleValue(valueByPageId.get(page.id)) == null ? withoutValue : withValue).push(page);
  }

  withValue.sort((a, b) => {
    const cmp = comparePropertyValues(
      valueByPageId.get(a.id) ?? null,
      valueByPageId.get(b.id) ?? null,
    );
    return direction === "desc" ? -cmp : cmp;
  });

  return [...withValue, ...withoutValue];
}

/** The Name column isn't a property, so filters address it with this reserved key. */
export const TITLE_FILTER_KEY = "__title";

export const FILTER_OPERATORS = [
  "contains",
  "equals",
  "notEquals",
  "gt",
  "lt",
  "isEmpty",
  "isNotEmpty",
  "checked",
  "unchecked",
] as const;

export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export interface TableSort {
  key: string;
  direction: "asc" | "desc";
}

export interface TableFilter {
  id: string;
  key: string;
  operator: FilterOperator;
  value: string;
}

const OPERATORS_BY_TYPE: Record<PagePropertyType | "title", FilterOperator[]> = {
  title: ["contains", "equals"],
  text: ["contains", "equals", "notEquals", "isEmpty", "isNotEmpty"],
  select: ["equals", "notEquals", "isEmpty", "isNotEmpty"],
  multiSelect: ["contains", "isEmpty", "isNotEmpty"],
  url: ["contains", "isEmpty", "isNotEmpty"],
  relation: ["contains", "isEmpty", "isNotEmpty"],
  number: ["equals", "gt", "lt", "isEmpty", "isNotEmpty"],
  date: ["equals", "gt", "lt", "isEmpty", "isNotEmpty"],
  checkbox: ["checked", "unchecked"],
};

export function operatorsForType(type: PagePropertyType | "title"): FilterOperator[] {
  return OPERATORS_BY_TYPE[type];
}

/** Operators that compare against a typed value (the rest stand on their own). */
export function operatorNeedsValue(operator: FilterOperator): boolean {
  return !["isEmpty", "isNotEmpty", "checked", "unchecked"].includes(operator);
}

function matchesFilter(
  cell: PageProperty["value"] | undefined,
  type: PagePropertyType | "title",
  filter: TableFilter,
): boolean {
  const empty = isEmptyPropertyValue(cell);
  switch (filter.operator) {
    case "isEmpty":
      return empty;
    case "isNotEmpty":
      return !empty;
    case "checked":
      return cell === true;
    case "unchecked":
      return cell !== true;
  }

  const wanted = filter.value.trim();
  if (type === "number") {
    if (empty) return false;
    const a = Number(cell);
    const b = Number(wanted);
    if (filter.operator === "gt") return a > b;
    if (filter.operator === "lt") return a < b;
    return a === b;
  }

  // A relation is filtered by one page: the filter's value is that page's id, not text to look for.
  if (type === "relation") return Array.isArray(cell) && cell.includes(wanted);

  const want = wanted.toLowerCase();
  if (Array.isArray(cell)) {
    // A multi-select matches when any one of its choices does.
    const choices = cell.map((choice) => choice.toLowerCase());
    if (filter.operator === "contains") return choices.some((choice) => choice.includes(want));
    if (filter.operator === "equals") return choices.includes(want);
    if (filter.operator === "notEquals") return !choices.includes(want);
    return false;
  }

  const have = empty ? "" : String(cell).toLowerCase();
  switch (filter.operator) {
    case "contains":
      return have.includes(want);
    case "equals":
      return !empty && have === want;
    case "notEquals":
      return have !== want;
    case "gt":
      return !empty && have > want; // ISO dates compare correctly as strings
    case "lt":
      return !empty && have < want;
    default:
      return true;
  }
}

/** A filter that still needs its value (or whose number is unreadable) is skipped, so typing never blanks the table. */
function isFilterReady(filter: TableFilter, type: PagePropertyType | "title"): boolean {
  if (!operatorNeedsValue(filter.operator)) return true;
  const value = filter.value.trim();
  if (value === "") return false;
  return type !== "number" || !Number.isNaN(Number(value));
}

/** Keeps the pages that satisfy every ready filter (AND). */
export function filterPages(
  pages: Page[],
  properties: PageProperty[],
  columns: DerivedColumn[],
  filters: TableFilter[],
): Page[] {
  const typeByKey = new Map<string, PagePropertyType | "title">(
    columns.map((c) => [c.key, c.type]),
  );
  typeByKey.set(TITLE_FILTER_KEY, "title");

  const active = filters.filter((f) => {
    const type = typeByKey.get(f.key);
    return type !== undefined && isFilterReady(f, type);
  });
  if (active.length === 0) return pages;

  const cellByPageAndKey = new Map<string, PageProperty["value"]>(
    properties.map((p) => [`${p.pageId}:${p.key}`, p.value]),
  );

  return pages.filter((page) =>
    active.every((filter) => {
      const type = typeByKey.get(filter.key)!;
      const cell =
        filter.key === TITLE_FILTER_KEY
          ? page.title
          : cellByPageAndKey.get(`${page.id}:${filter.key}`);
      return matchesFilter(cell, type, filter);
    }),
  );
}

export interface PageGroup {
  /** The raw cell value shared by the group; `null` collects pages with no value. */
  value: PageProperty["value"];
  pages: Page[];
}

/**
 * Splits pages into groups by one column's value. Groups follow the
 * column's natural order (numbers numerically, text alphabetically), with
 * the "no value" group always last. A multi-select is grouped by its first
 * choice. Row order inside a group is preserved, so a sort applied
 * beforehand still holds.
 */
export function groupPagesByColumn(
  pages: Page[],
  properties: PageProperty[],
  column: DerivedColumn,
): PageGroup[] {
  const valueByPageId = new Map<string, PageProperty["value"]>(
    properties.filter((p) => p.key === column.key).map((p) => [p.pageId, p.value]),
  );

  const groups = new Map<PageProperty["value"], Page[]>();
  for (const page of pages) {
    const raw = singleValue(valueByPageId.get(page.id));
    const value = raw === "" ? null : raw;
    const members = groups.get(value);
    if (members) members.push(page);
    else groups.set(value, [page]);
  }

  return [...groups.entries()]
    .map(([value, members]) => ({ value, pages: members }))
    .sort((a, b) => comparePropertyValues(a.value, b.value));
}

export const AGGREGATE_KINDS = [
  "none",
  "count",
  "empty",
  "sum",
  "average",
  "min",
  "max",
  "percentChecked",
] as const;

export type AggregateKind = (typeof AGGREGATE_KINDS)[number];

/** The summary a column can show in the footer, by its type (the first entry, "none", is the default). */
const AGGREGATES_BY_TYPE: Record<PagePropertyType, AggregateKind[]> = {
  text: ["none", "count", "empty"],
  select: ["none", "count", "empty"],
  multiSelect: ["none", "count", "empty"],
  url: ["none", "count", "empty"],
  relation: ["none", "count", "empty"],
  date: ["none", "count", "empty"],
  number: ["none", "count", "empty", "sum", "average", "min", "max"],
  checkbox: ["none", "percentChecked"],
};

export function aggregatesForType(type: PagePropertyType): AggregateKind[] {
  return AGGREGATES_BY_TYPE[type];
}

/** The summary to show for a column: a stored choice that does not fit the column's type is ignored. */
export function effectiveAggregate(
  chosen: AggregateKind | undefined,
  type: PagePropertyType,
): AggregateKind {
  return chosen && AGGREGATES_BY_TYPE[type].includes(chosen) ? chosen : "none";
}

/** One value per page for a column; `null` where the page has no such property. */
export function columnValues(
  pages: Page[],
  properties: PageProperty[],
  key: string,
): PageProperty["value"][] {
  const valueByPageId = new Map<string, PageProperty["value"]>(
    properties.filter((p) => p.key === key).map((p) => [p.pageId, p.value]),
  );
  return pages.map((page) => valueByPageId.get(page.id) ?? null);
}

/**
 * Summarises one column's values. Missing and blank cells count as empty, and the number
 * summaries use only the cells that hold a finite number. `null` means there is nothing to show
 * (no numbers to average, no rows to take a percentage of); a sum of nothing is 0.
 * `percentChecked` is a fraction from 0 to 1 over all rows, so a row with no value is unchecked.
 */
export function aggregate(values: PageProperty["value"][], kind: AggregateKind): number | null {
  const filled = values.filter((value) => !isEmptyPropertyValue(value)).length;
  if (kind === "none") return null;
  if (kind === "count") return filled;
  if (kind === "empty") return values.length - filled;
  if (kind === "percentChecked") {
    if (values.length === 0) return null;
    return values.filter((value) => value === true).length / values.length;
  }

  const numbers = values.filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value),
  );
  if (kind === "sum") return numbers.reduce((total, value) => total + value, 0);
  if (numbers.length === 0) return null;
  if (kind === "min") return Math.min(...numbers);
  if (kind === "max") return Math.max(...numbers);
  return numbers.reduce((total, value) => total + value, 0) / numbers.length;
}

/** Latin digits in either language, like the rest of the app (Arabic-Indic digits are task 6.4). */
export function formatAggregate(
  kind: AggregateKind,
  value: number | null,
  locale: string,
): string {
  if (value === null) return "—";
  const options: Intl.NumberFormatOptions =
    kind === "percentChecked"
      ? { style: "percent", maximumFractionDigits: 0 }
      : { maximumFractionDigits: 2 };
  return new Intl.NumberFormat(`${locale}-u-nu-latn`, options).format(value);
}
