import { useCallback, useMemo } from "react";

import { useT } from "@/i18n/useT";
import { withRelationTitles } from "@/lib/relations";
import { usePageStore } from "@/stores/usePageStore";
import type { PageProperty } from "@/types/entities";

/** The properties as sorting and grouping should read them: a relation counts as its first page's title. */
export function usePropertiesForSorting(properties: PageProperty[]): PageProperty[] {
  const pagesById = usePageStore((state) => state.pagesById);
  return useMemo(() => withRelationTitles(properties, pagesById), [properties, pagesById]);
}

/** Names a page for a card or a filter; `null` when it is in the trash or gone. */
export function usePageTitleOf(): (pageId: string) => string | null {
  const t = useT();
  const pagesById = usePageStore((state) => state.pagesById);
  return useCallback(
    (pageId: string) =>
      Object.hasOwn(pagesById, pageId) ? pagesById[pageId].title || t("common.untitled") : null,
    [pagesById, t],
  );
}
