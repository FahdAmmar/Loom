import { ApiError } from "@/api/client";
import { mockDb, networkDelay } from "@/api/_mockDb";
import { removePropertyLinks, syncPropertyLinks } from "@/api/links";
import {
  getMultiSelectOptions,
  hasChoices,
  normalizeMultiValue,
  parseOptionList,
  SELECT_PRESET_OPTIONS,
} from "@/lib/properties";
import { cleanRelationIds, MAX_RELATION_PAGES, readRelationIds } from "@/lib/relations";
import { normalizeWebUrl } from "@/lib/url";
import type { PageProperty, PagePropertyType } from "@/types/entities";

export async function getPropertiesForPage(pageId: string): Promise<PageProperty[]> {
  await networkDelay(100);
  return Object.values(mockDb.read().pageProperties).filter((p) => p.pageId === pageId);
}

/** Properties for many pages in one round trip — used by database-view
 * blocks, which would otherwise need one call per row (N+1). */
export async function getPropertiesForPages(pageIds: string[]): Promise<PageProperty[]> {
  await networkDelay(120);
  const idSet = new Set(pageIds);
  return Object.values(mockDb.read().pageProperties).filter((p) => idSet.has(p.pageId));
}

export async function addProperty(
  pageId: string,
  key: string,
  type: PagePropertyType,
  options?: string[],
): Promise<PageProperty> {
  await networkDelay(100);
  const db = mockDb.read();
  const trimmed = key.trim();
  if (!trimmed) throw new ApiError("A property needs a name.");

  const property: PageProperty = {
    id: `prop-${crypto.randomUUID()}`,
    pageId,
    key: trimmed,
    type,
    value: type === "checkbox" ? false : null,
  };
  // Only a select or multi-select has choices; an empty list means "use the shared preset".
  if (hasChoices(type) && options?.length)
    property.options = parseOptionList(options.join(","));
  db.pageProperties[property.id] = property;
  mockDb.write(db);
  return property;
}

/** Creates the same new property (empty value) on every page in `pageIds`
 * at once — used when a database-view table adds a new column, so it's
 * immediately available to fill in on every existing row rather than
 * needing to be created one row at a time. */
export async function addPropertyToPages(
  pageIds: string[],
  key: string,
  type: PagePropertyType,
): Promise<PageProperty[]> {
  await networkDelay(120);
  const trimmed = key.trim();
  if (!trimmed) throw new ApiError("A property needs a name.");

  const db = mockDb.read();
  const created: PageProperty[] = pageIds.map((pageId) => ({
    id: `prop-${crypto.randomUUID()}`,
    pageId,
    key: trimmed,
    type,
    value: type === "checkbox" ? false : null,
  }));
  for (const property of created) db.pageProperties[property.id] = property;
  mockDb.write(db);
  return created;
}

/**
 * What may be stored for a URL or multi-select property, as the API's own check of its input. A URL
 * must be an http(s) address (it is stored in its normalised form); a multi-select must be a list of
 * strings, of which only the property's current choices are kept; a relation must be a list of page
 * ids, of which only pages that exist (the trash counts) and are not the row itself are kept.
 * Other types are stored as given.
 */
function checkedValue(
  property: PageProperty,
  value: PageProperty["value"],
  pageExists: (id: string) => boolean,
): PageProperty["value"] {
  if (property.type === "url") {
    if (value === null || value === "") return null;
    const href = typeof value === "string" ? normalizeWebUrl(value) : null;
    if (href === null) throw new ApiError("A link must be a web address (http or https).", 400);
    return href;
  }
  if (property.type === "multiSelect") {
    if (value === null) return null;
    if (!Array.isArray(value) || value.some((choice) => typeof choice !== "string"))
      throw new ApiError("A multi-select value must be a list of choices.", 400);
    const kept = normalizeMultiValue(value, getMultiSelectOptions(property));
    return kept.length > 0 ? kept : null;
  }
  if (property.type === "relation") {
    if (value === null) return null;
    if (!Array.isArray(value) || value.some((id) => typeof id !== "string"))
      throw new ApiError("A relation value must be a list of pages.", 400);
    const kept = cleanRelationIds(value, property.pageId, pageExists);
    if (kept.length > MAX_RELATION_PAGES)
      throw new ApiError(`A relation can point at ${MAX_RELATION_PAGES} pages at most.`, 400);
    return kept.length > 0 ? kept : null;
  }
  return value;
}

export async function updatePropertyValue(
  id: string,
  value: PageProperty["value"],
): Promise<PageProperty> {
  await networkDelay(90);
  const db = mockDb.read();
  const existing = db.pageProperties[id];
  if (!existing) throw new ApiError(`No property found with id "${id}".`, 404);

  const pageExists = (pageId: string) => Object.hasOwn(db.pages, pageId);
  const updated: PageProperty = {
    ...existing,
    value: checkedValue(existing, value, pageExists),
  };
  db.pageProperties[id] = updated;
  // The edges that make a relation show in backlinks and the graph are saved with the value.
  if (updated.type === "relation") {
    syncPropertyLinks(db, updated.pageId, updated.id, readRelationIds(updated.value));
  }
  mockDb.write(db);
  return updated;
}

/** Replaces a select or multi-select property's choices. An empty list reverts it to the shared preset; its current value is left untouched either way. */
export async function updatePropertyOptions(
  id: string,
  options: string[],
): Promise<PageProperty> {
  await networkDelay(90);
  const db = mockDb.read();
  const existing = db.pageProperties[id];
  if (!existing) throw new ApiError(`No property found with id "${id}".`, 404);
  if (!hasChoices(existing.type))
    throw new ApiError("Only select and multi-select properties have options.", 400);

  const cleaned = parseOptionList(options.join(","));
  const { options: _previous, ...rest } = existing;
  const updated: PageProperty = cleaned.length ? { ...rest, options: cleaned } : rest;
  db.pageProperties[id] = updated;
  mockDb.write(db);
  return updated;
}

/**
 * Adds choices to every select property named `key` on `pageIds` in one call, so a board's "new
 * choice" is not one round trip per card. Each property keeps its own choices (the shared preset
 * when it had none) and gains the new ones at the end. Returns the properties it saved.
 */
export async function addSelectOptionsToPages(
  pageIds: string[],
  key: string,
  options: string[],
): Promise<PageProperty[]> {
  await networkDelay(120);
  const added = parseOptionList(options.join(","));
  if (added.length === 0) throw new ApiError("A choice needs a name.", 400);

  const idSet = new Set(pageIds);
  const db = mockDb.read();
  const updated: PageProperty[] = [];
  for (const property of Object.values(db.pageProperties)) {
    if (!idSet.has(property.pageId) || property.key !== key || property.type !== "select") {
      continue;
    }
    const current = property.options?.length ? property.options : SELECT_PRESET_OPTIONS;
    const next: PageProperty = {
      ...property,
      options: parseOptionList([...current, ...added].join(",")),
    };
    db.pageProperties[property.id] = next;
    updated.push(next);
  }
  if (updated.length === 0) throw new ApiError(`No select property "${key}" found.`, 404);

  mockDb.write(db);
  return updated;
}

export async function deleteProperty(id: string): Promise<void> {
  await networkDelay();
  const db = mockDb.read();
  delete db.pageProperties[id];
  removePropertyLinks(db, id);
  mockDb.write(db);
}
