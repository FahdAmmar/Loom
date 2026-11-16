import { createContext, useContext } from "react";

const NONE: ReadonlySet<string> = new Set();

/**
 * Carries the ids of linked blocks that are gone, from the page down to every block's editor.
 * Lives in a non-component file so the files that use it stay Fast Refresh friendly.
 */
export const MissingBlockLinksContext = createContext<ReadonlySet<string>>(NONE);

export function useMissingBlockLinks(): ReadonlySet<string> {
  return useContext(MissingBlockLinksContext);
}
