import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { buildCardDetails, resolveBoardSort } from "@/features/database/boardUtils";
import { BoardSortControl } from "@/features/database/components/BoardSortControl";
import { CardPropertiesMenu } from "@/features/database/components/CardPropertiesMenu";
import { GalleryCard } from "@/features/database/components/GalleryCard";
import { NoSubpages } from "@/features/database/components/NoSubpages";
import { TableFilters } from "@/features/database/components/TableFilters";
import { usePageTitleOf, usePropertiesForSorting } from "@/features/database/relationHooks";
import {
  MAX_GALLERY_PROPERTIES,
  resolveGalleryProperties,
  toggleGalleryProperty,
} from "@/features/database/galleryUtils";
import {
  filterPages,
  sortPagesByColumn,
  type DerivedColumn,
  type TableFilter,
  type TableSort,
} from "@/features/database/tableUtils";
import type { DatabaseViewPatch } from "@/features/database/viewConfig";
import { useToast } from "@/hooks/useToast";
import { useT } from "@/i18n/useT";
import type { Page, PageProperty } from "@/types/entities";

interface DatabaseGalleryViewProps {
  pages: Page[];
  properties: PageProperty[];
  columns: DerivedColumn[];
  /** Filters, sort and the card properties belong to the view the block stores. */
  filters: TableFilter[];
  sort: TableSort | null;
  visibleProperties: string[];
  onSettingsChange: (patch: DatabaseViewPatch) => void;
  /** Creates a sub-page; `undefined` when there is nothing to add it to. */
  onAddPage: () => Promise<Page | undefined>;
}

/**
 * The sub-pages of the database as a grid of cards. Every card is a real link, so it opens with a
 * click, a middle click or the keyboard like any other page link. Filters and sort come from the
 * view; with no sort the cards follow page order.
 */
export function DatabaseGalleryView({
  pages,
  properties,
  columns,
  filters,
  sort,
  visibleProperties,
  onSettingsChange,
  onAddPage,
}: DatabaseGalleryViewProps) {
  const t = useT();
  const { toast } = useToast();
  const [isAdding, setAdding] = useState(false);

  const activeSort = useMemo(() => resolveBoardSort(sort, columns), [sort, columns]);
  const shownProperties = useMemo(
    () => resolveGalleryProperties(visibleProperties, columns),
    [visibleProperties, columns],
  );
  const titleOf = usePageTitleOf();
  const sortableProperties = usePropertiesForSorting(properties);
  const detailsOf = useMemo(
    () => buildCardDetails(properties, shownProperties, titleOf),
    [properties, shownProperties, titleOf],
  );
  const cards = useMemo(() => {
    const filtered = filterPages(pages, properties, columns, filters);
    return activeSort
      ? sortPagesByColumn(filtered, sortableProperties, activeSort.column, activeSort.direction)
      : filtered;
  }, [pages, properties, sortableProperties, columns, filters, activeSort]);

  async function addPage() {
    setAdding(true);
    try {
      await onAddPage();
    } catch {
      toast(t("galleryView.addFailed"), "error");
    } finally {
      setAdding(false);
    }
  }

  if (pages.length === 0) return <NoSubpages onAddPage={() => void addPage()} />;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-start gap-3 print:hidden">
        <TableFilters
          columns={columns}
          properties={properties}
          filters={filters}
          onChange={(next) => onSettingsChange({ filters: next })}
        />
        <BoardSortControl
          columns={columns}
          sort={activeSort}
          onChange={(next) => onSettingsChange({ sort: next })}
        />
        {columns.length > 0 && (
          <CardPropertiesMenu
            columns={columns}
            visible={shownProperties}
            max={MAX_GALLERY_PROPERTIES}
            onToggle={(name, shown) =>
              onSettingsChange({
                visibleProperties: toggleGalleryProperty(
                  visibleProperties,
                  columns,
                  name,
                  shown,
                ),
              })
            }
          />
        )}
      </div>
      {cards.length === 0 && (
        <div className="flex flex-col items-center gap-1 px-3 py-4 text-center">
          <p className="text-muted-foreground text-sm">{t("filter.noMatches")}</p>
          <button
            type="button"
            onClick={() => onSettingsChange({ filters: [] })}
            className="text-text-faint hover:text-foreground text-xs underline"
          >
            {t("filter.clear")}
          </button>
        </div>
      )}
      <ul
        aria-label={t("galleryView.list")}
        className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3"
      >
        {cards.map((page) => (
          <GalleryCard key={page.id} page={page} details={detailsOf(page.id)} />
        ))}
        <li className="print:hidden">
          <button
            type="button"
            disabled={isAdding}
            onClick={() => void addPage()}
            className="border-border text-text-faint hover:text-foreground hover:bg-accent focus-visible:ring-ring flex h-full min-h-16 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs outline-none focus-visible:ring-2 disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            {t("page.new")}
          </button>
        </li>
      </ul>
    </div>
  );
}
