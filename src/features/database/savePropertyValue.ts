import { upsertProperty } from "@/features/database/boardUtils";
import type { PageProperty, PagePropertyType } from "@/types/entities";

export interface SavePropertyDeps {
  /** Always the newest list: another save may have changed it while this one was waiting. */
  getProperties: () => PageProperty[];
  setProperties: (next: PageProperty[]) => void;
  addProperty: (
    pageId: string,
    key: string,
    type: PagePropertyType,
    options?: string[],
  ) => Promise<PageProperty>;
  updatePropertyValue: (id: string, value: PageProperty["value"]) => Promise<PageProperty>;
}

/**
 * Saves one page's value for a property of `type`. A page that has no such property yet gets one
 * first (create, then set). Local state only ever receives what the API confirmed, so a failure
 * leaves it as it was and rejects; the caller shows the error. The one exception is a property that
 * was created and could not be filled: it exists, so it stays. `newPropertyOptions` picks the
 * choices of a select property that is created here.
 */
export async function savePropertyValue(
  pageId: string,
  key: string,
  type: PagePropertyType,
  value: PageProperty["value"],
  deps: SavePropertyDeps,
  newPropertyOptions?: (current: PageProperty[]) => string[] | undefined,
): Promise<void> {
  const find = () =>
    deps.getProperties().find((property) => property.pageId === pageId && property.key === key);

  let property = find();
  if (property === undefined && value === null) return; // already shows as having no value
  if (property !== undefined && (property.value ?? null) === value) return;

  if (property === undefined) {
    property = await deps.addProperty(
      pageId,
      key,
      type,
      newPropertyOptions?.(deps.getProperties()),
    );
    deps.setProperties(upsertProperty(deps.getProperties(), property));
  }

  const updated = await deps.updatePropertyValue(property.id, value);
  deps.setProperties(upsertProperty(deps.getProperties(), updated));
}
