import {
  groupPagesByColumn,
  type DerivedColumn,
  type TableSort,
} from "@/features/database/tableUtils";
import {
  formatPropertyValue,
  MAX_OPTIONS,
  parseOptionList,
  SELECT_PRESET_OPTIONS,
} from "@/lib/properties";
import type { Page, PageProperty, PagePropertyType } from "@/types/entities";

/** One column of a board: the pages whose select property has `value` (`null`: no value). */
export interface PageBoardColumn {
  /** Stable and unique, so it can be a drag-and-drop target id. */
  id: string;
  value: string | null;
  pages: Page[];
}

const COLUMN_ID_PREFIX = "board-column:";
export const NO_VALUE_COLUMN_ID = `${COLUMN_ID_PREFIX}none`;

export function boardColumnId(value: string | null): string {
  return value === null ? NO_VALUE_COLUMN_ID : `${COLUMN_ID_PREFIX}value:${value}`;
}

/** Cards and columns are both drop targets; their ids tell them apart (a card's is its page id). */
export function isBoardColumnId(id: string | number): boolean {
  return String(id).startsWith(COLUMN_ID_PREFIX);
}

/** A board can only group by a select property, so only those are offered. */
export function selectColumns(columns: DerivedColumn[]): DerivedColumn[] {
  return columns.filter((column) => column.type === "select");
}

/**
 * The property a board groups by. A stored key that no longer names a select column (the column
 * disappeared, or was never chosen) falls back to the first select column; `""` if there is none.
 */
export function resolveBoardKey(storedKey: string, columns: DerivedColumn[]): string {
  const candidates = selectColumns(columns);
  if (candidates.some((column) => column.key === storedKey)) return storedKey;
  return candidates[0]?.key ?? "";
}

const hasKey = (property: PageProperty, key: string) =>
  property.key === key && property.type === "select";

/**
 * The choices of a select column, in the order they first appear across the pages' properties. A
 * property with no options of its own offers the shared preset, as it does in the page editor.
 */
export function collectBoardOptions(properties: PageProperty[], key: string): string[] {
  const options = new Set<string>();
  for (const property of properties) {
    if (!hasKey(property, key)) continue;
    for (const option of property.options?.length ? property.options : SELECT_PRESET_OPTIONS) {
      options.add(option);
    }
  }
  return [...options];
}

/**
 * Splits pages into board columns: one per choice (empty ones too, so a card can be dropped there),
 * then one per value a page holds that is no longer a choice, then "no value" last. Choices come
 * from every property of the key, not only from `pages`, so filtering never removes a column.
 */
export function buildBoardColumns(
  pages: Page[],
  properties: PageProperty[],
  key: string,
): PageBoardColumn[] {
  const pagesByValue = new Map<string | null, Page[]>();
  for (const group of groupPagesByColumn(pages, properties, { key, type: "select" })) {
    // A stored value that is not text (a damaged record) joins the column of its text form.
    const value = group.value === null ? null : String(group.value);
    pagesByValue.set(value, [...(pagesByValue.get(value) ?? []), ...group.pages]);
  }

  const options = collectBoardOptions(properties, key);
  const leftovers = [...pagesByValue.keys()].filter(
    (value): value is string => value !== null && !options.includes(value),
  );

  return [...options, ...leftovers, null].map((value) => ({
    id: boardColumnId(value),
    value,
    pages: pagesByValue.get(value) ?? [],
  }));
}

export function findColumnOfPage(
  columns: PageBoardColumn[],
  pageId: string,
): PageBoardColumn | undefined {
  return columns.find((column) => column.pages.some((page) => page.id === pageId));
}

/** The column a drop target belongs to: the column itself, or the column holding that card. */
export function findDropColumn(
  columns: PageBoardColumn[],
  overId: string | number | null | undefined,
): PageBoardColumn | undefined {
  if (overId === null || overId === undefined) return undefined;
  return (
    columns.find((column) => column.id === overId) ?? findColumnOfPage(columns, String(overId))
  );
}

/** A board's sort, or `null` when none is set or its column is gone (the setting is kept, not applied). */
export interface BoardSort {
  column: DerivedColumn;
  direction: TableSort["direction"];
}

export function resolveBoardSort(
  sort: TableSort | null,
  columns: DerivedColumn[],
): BoardSort | null {
  const column = sort && columns.find((candidate) => candidate.key === sort.key);
  return sort && column ? { column, direction: sort.direction } : null;
}

/**
 * `pages` with one of them at `index` among the others, the way `api/pages.ts` `movePage` counts, so a
 * board can show a reorder before the save has finished.
 */
export function reorderPages(pages: Page[], pageId: string, index: number): Page[] {
  const moving = pages.find((page) => page.id === pageId);
  if (!moving) return pages;
  const others = pages.filter((page) => page.id !== pageId);
  others.splice(Math.max(0, Math.min(index, others.length)), 0, moving);
  return others;
}

/**
 * The index `movePage` needs to put a card where `overId` is in its column. `siblings` are all the
 * rows in page order and `column` the cards on screen in that column (fewer when filtered), so a
 * card lands next to the one it was dropped on whatever is hidden in between. Moving down puts it
 * after the card, moving up before it, as dragging in a list does. `null` when nothing changes.
 */
export function dropIndexWithinColumn(
  siblings: Page[],
  column: Page[],
  pageId: string,
  overId: string,
): number | null {
  const from = column.findIndex((page) => page.id === pageId);
  const to = column.findIndex((page) => page.id === overId);
  if (from === -1 || to === -1 || from === to) return null;

  const overIndex = siblings
    .filter((page) => page.id !== pageId)
    .findIndex((page) => page.id === overId);
  if (overIndex === -1) return null;
  return to > from ? overIndex + 1 : overIndex;
}

export type NewChoicesPlan = { choices: string[] } | { error: "empty" | "duplicate" | "limit" };

/**
 * What typing `input` in "New choice" would add: the names (several can be typed, separated by
 * commas, as in the property editor) that the board does not have yet, or why nothing can be added.
 * `current` is every choice on the board, because the limit applies to what the board shows.
 */
export function planNewChoices(current: string[], input: string): NewChoicesPlan {
  const typed = parseOptionList(input);
  if (typed.length === 0) return { error: "empty" };

  const known = new Set(current.map((choice) => choice.toLowerCase()));
  const choices = typed.filter((choice) => !known.has(choice.toLowerCase()));
  if (choices.length === 0) return { error: "duplicate" };
  if (current.length + choices.length > MAX_OPTIONS) return { error: "limit" };
  return { choices };
}

/**
 * The choices a new select property (on a page that had none) should start with, so the value it is
 * about to get is one of them. `undefined` when every property of the key uses the shared preset.
 */
export function optionsForNewProperty(
  properties: PageProperty[],
  key: string,
): string[] | undefined {
  const usesOwnOptions = properties.some(
    (property) => hasKey(property, key) && property.options?.length,
  );
  return usesOwnOptions ? collectBoardOptions(properties, key) : undefined;
}

/** Replaces the property with the same id, or adds it at the end. */
export function upsertProperty(
  properties: PageProperty[],
  property: PageProperty,
): PageProperty[] {
  return properties.some((existing) => existing.id === property.id)
    ? properties.map((existing) => (existing.id === property.id ? property : existing))
    : [...properties, property];
}

/**
 * The properties as a view should draw them while changes are still being saved: each page that is
 * on its way to a new value (a board column, a calendar day) already holds it. Pages that had no
 * property get a stand-in of `type` that is only ever drawn, never saved.
 */
export function withPendingValues(
  properties: PageProperty[],
  key: string,
  pending: Record<string, string | null>,
  type: PagePropertyType = "select",
): PageProperty[] {
  const pendingIds = Object.keys(pending);
  if (pendingIds.length === 0) return properties;

  const shown = properties.map((property) =>
    property.key === key && Object.hasOwn(pending, property.pageId)
      ? { ...property, value: pending[property.pageId] }
      : property,
  );
  const standIns: PageProperty[] = pendingIds
    .filter((pageId) => !properties.some((p) => p.pageId === pageId && p.key === key))
    .map((pageId) => ({
      id: `pending:${pageId}`,
      pageId,
      key,
      type,
      value: pending[pageId],
    }));
  return [...shown, ...standIns];
}

/**
 * One extra property on a card as text, or `null` when there is nothing to show (no value, an
 * unchecked box). A checked box is shown as its name alone.
 */
export function describeCardProperty(
  property: PageProperty,
  titleOf?: (pageId: string) => string | null,
): string | null {
  if (property.value === true) return property.key;
  const text = formatPropertyValue(property, titleOf);
  return text === null ? null : `${property.key}: ${text}`;
}

/**
 * Looks up what a card shows besides its title: the chosen properties of a page, each written out
 * ("Owner: Sara"), in the order they were chosen. Empty values are left out. Shared by the board
 * and the gallery, so both write a property the same way.
 */
export function buildCardDetails(
  properties: PageProperty[],
  visibleProperties: string[],
  titleOf?: (pageId: string) => string | null,
): (pageId: string) => string[] {
  const propertyOf = new Map(properties.map((p) => [`${p.pageId}\u0000${p.key}`, p]));
  return (pageId) =>
    visibleProperties.flatMap((name) => {
      const property = propertyOf.get(`${pageId}\u0000${name}`);
      const text = property ? describeCardProperty(property, titleOf) : null;
      return text ? [text] : [];
    });
}
