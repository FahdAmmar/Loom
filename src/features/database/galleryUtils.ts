import type { DerivedColumn } from "@/features/database/tableUtils";

/** A gallery card is small: more than three properties would crowd the title out. */
export const MAX_GALLERY_PROPERTIES = 3;

/**
 * The properties a gallery card shows: the stored names that are still columns, once each, at most
 * three. A name whose column is gone is skipped, not deleted, so it shows again if the column returns.
 */
export function resolveGalleryProperties(stored: string[], columns: DerivedColumn[]): string[] {
  const existing = new Set(columns.map((column) => column.key));
  const shown = [...new Set(stored)].filter((name) => existing.has(name));
  return shown.slice(0, MAX_GALLERY_PROPERTIES);
}

/** Switches one property on or off; switching one on with three already shown changes nothing. */
export function toggleGalleryProperty(
  stored: string[],
  columns: DerivedColumn[],
  name: string,
  shown: boolean,
): string[] {
  if (!shown) return stored.filter((existing) => existing !== name);
  if (stored.includes(name)) return stored;
  if (resolveGalleryProperties(stored, columns).length >= MAX_GALLERY_PROPERTIES) return stored;
  return [...stored, name];
}
