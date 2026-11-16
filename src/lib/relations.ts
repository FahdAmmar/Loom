import type { Page, PageProperty } from "@/types/entities";

/** The most pages one relation can point at; it keeps a row, and a backup, a sensible size. */
export const MAX_RELATION_PAGES = 100;

/** The page ids of a relation value, each once, in the order they were picked; anything else means "no pages". */
export function readRelationIds(value: PageProperty["value"] | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id) => typeof id === "string" && id !== ""))];
}

export interface ResolvedRelation {
  /** The pages that can be opened, in the order they were picked. */
  pages: Page[];
  /** Ids of pages that are in the trash or gone. They stay in the value, so restoring a page brings its chip back. */
  missingIds: string[];
}

/**
 * Splits a relation's ids into pages that exist and ids that do not. `pagesById` holds only live
 * pages, so a trashed page and a deleted one look the same here, as the person sees them.
 */
export function resolveRelation(
  ids: readonly string[],
  pagesById: Readonly<Record<string, Page>>,
): ResolvedRelation {
  const pages: Page[] = [];
  const missingIds: string[] = [];
  for (const id of ids) {
    // `hasOwn`: an id read from a backup must never reach `Object.prototype`.
    if (Object.hasOwn(pagesById, id)) pages.push(pagesById[id]);
    else missingIds.push(id);
  }
  return { pages, missingIds };
}

/**
 * The ids to store for a relation: only pages that exist, each once, never the row's own page.
 * The caller checks the length against `MAX_RELATION_PAGES` (it must refuse, not cut).
 */
export function cleanRelationIds(
  ids: readonly string[],
  rowPageId: string,
  pageExists: (id: string) => boolean,
): string[] {
  return readRelationIds([...ids]).filter((id) => id !== rowPageId && pageExists(id));
}

/** Takes the given pages out of every relation value in `properties`, in place (a permanent delete). */
export function pruneRelationValues(
  properties: Record<string, PageProperty>,
  removedIds: ReadonlySet<string>,
): void {
  for (const property of Object.values(properties)) {
    if (property.type !== "relation") continue;
    const ids = readRelationIds(property.value);
    const kept = ids.filter((id) => !removedIds.has(id));
    if (kept.length === ids.length) continue;
    properties[property.id] = { ...property, value: kept.length > 0 ? kept : null };
  }
}

/**
 * The same properties with each relation value replaced by the title of its first page, so that
 * sorting and grouping by a relation column go by name and not by id. Other properties pass through.
 */
export function withRelationTitles(
  properties: PageProperty[],
  pagesById: Readonly<Record<string, Page>>,
): PageProperty[] {
  if (!properties.some((property) => property.type === "relation")) return properties;
  return properties.map((property) => {
    if (property.type !== "relation") return property;
    const first = resolveRelation(readRelationIds(property.value), pagesById).pages[0];
    return { ...property, value: first ? first.title : null };
  });
}

/** Every page id the relation column `key` points at, each once, in the order the rows list them. */
export function relationTargetIds(properties: readonly PageProperty[], key: string): string[] {
  const ids = new Set<string>();
  for (const property of properties) {
    if (property.type !== "relation" || property.key !== key) continue;
    for (const id of readRelationIds(property.value)) ids.add(id);
  }
  return [...ids];
}
