import { optionsForNewProperty } from "@/features/database/boardUtils";
import {
  savePropertyValue,
  type SavePropertyDeps,
} from "@/features/database/savePropertyValue";

export type MovePageDeps = SavePropertyDeps;

/**
 * Puts a page in another board column by saving the new value of its select property (see
 * `savePropertyValue`). A select that is created for the page starts with the board's own choices,
 * so the value it is about to get is one of them.
 */
export function movePageToColumn(
  pageId: string,
  key: string,
  value: string | null,
  deps: MovePageDeps,
): Promise<void> {
  return savePropertyValue(pageId, key, "select", value, deps, (current) =>
    optionsForNewProperty(current, key),
  );
}
