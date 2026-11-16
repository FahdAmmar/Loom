import { useEffect, useId, useMemo, useState } from "react";

import * as propertiesApi from "@/api/pageProperties";
import { DatabaseBoardView } from "@/features/database/components/DatabaseBoardView";
import { DatabaseCalendarView } from "@/features/database/components/DatabaseCalendarView";
import { DatabaseGalleryView } from "@/features/database/components/DatabaseGalleryView";
import { TableView } from "@/features/database/components/TableView";
import { ViewTabs } from "@/features/database/components/ViewTabs";
import { deriveTableColumns } from "@/features/database/tableUtils";
import {
  addView,
  createView,
  deleteView,
  duplicateView,
  getActiveView,
  readDatabaseContent,
  setActiveView,
  uniqueViewName,
  updateView,
  VIEW_TYPE_LABEL_KEYS,
  type DatabaseContent,
  type DatabaseView,
  type DatabaseViewPatch,
  type DatabaseViewType,
} from "@/features/database/viewConfig";
import { useT } from "@/i18n/useT";
import { usePageStore } from "@/stores/usePageStore";
import type { Page, PageProperty } from "@/types/entities";

interface DatabaseBlockViewProps {
  /** The page this block lives in — its direct children are the rows. */
  pageId: string;
  /** The block's stored content; its views (filters, sort, grouping) live in it. */
  content: Record<string, unknown>;
  /** Gets the changed part of the content; the block merges it with the keys it does not own. */
  onChange: (next: DatabaseContent) => void;
}

/**
 * A live table of this page's sub-pages. There's no separately stored
 * "database schema" — the columns are the union of whatever properties
 * the child pages already happen to have (see `deriveTableColumns`), and
 * the rows are just `Page` records with `parentId === pageId`. Nothing
 * here is stored redundantly; it's all computed at render time from data
 * that already exists for other reasons.
 */
export function DatabaseBlockView({ pageId, content, onChange }: DatabaseBlockViewProps) {
  const t = useT();
  const idPrefix = useId();
  const config = useMemo(() => readDatabaseContent(content), [content]);
  const view = getActiveView(config);
  const pagesById = usePageStore((s) => s.pagesById);
  const createPage = usePageStore((s) => s.createPage);
  const movePage = usePageStore((s) => s.movePage);
  const [properties, setProperties] = useState<PageProperty[] | null>(null);

  const parentPage = pagesById[pageId] as Page | undefined;
  const childPages = Object.values(pagesById)
    .filter((p) => p.parentId === pageId)
    .sort((a, b) => a.order - b.order);
  const childIds = childPages.map((p) => p.id);
  const childIdsKey = childIds.join(",");

  useEffect(() => {
    let cancelled = false;
    propertiesApi.getPropertiesForPages(childIds).then((props) => {
      if (!cancelled) setProperties(props);
    });
    return () => {
      cancelled = true;
    };
    // Re-fetch only when the *set* of children changes, not on every
    // unrelated pagesById update (e.g. a sibling page being renamed).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [childIdsKey]);

  async function handleAddPage(): Promise<Page | undefined> {
    if (!parentPage) return undefined;
    return createPage(parentPage.workspaceId, pageId);
  }

  function handleReorderPage(id: string, index: number): Promise<boolean> {
    return movePage(id, pageId, index);
  }

  function handlePropertiesChange(next: PageProperty[]) {
    setProperties(next);
  }

  // An unnamed view shows under the name of its type, so that is the name its siblings must avoid.
  const shownName = (v: DatabaseView) => v.name || t(VIEW_TYPE_LABEL_KEYS[v.type]);
  const withShownNames = () => config.views.map((v) => ({ ...v, name: shownName(v) }));

  function handleSettingsChange(patch: DatabaseViewPatch) {
    onChange(updateView(config, view.id, patch));
  }

  function handleAddView(type: DatabaseViewType) {
    const name = uniqueViewName(t(VIEW_TYPE_LABEL_KEYS[type]), withShownNames());
    onChange(addView(config, createView(crypto.randomUUID(), type, name)));
  }

  function handleDuplicateView(viewId: string) {
    const source = config.views.find((v) => v.id === viewId);
    if (!source) return;
    const name = uniqueViewName(
      t("view.copyOf", { name: shownName(source) }),
      withShownNames(),
    );
    onChange(duplicateView(config, viewId, crypto.randomUUID(), name));
  }

  const columns = properties ? deriveTableColumns(properties) : [];

  return (
    <ViewTabs
      views={config.views}
      activeViewId={view.id}
      idPrefix={idPrefix}
      onSelect={(viewId) => onChange(setActiveView(config, viewId))}
      onAdd={handleAddView}
      onRename={(viewId, name) => onChange(updateView(config, viewId, { name }))}
      onDuplicate={handleDuplicateView}
      onDelete={(viewId) => onChange(deleteView(config, viewId))}
    >
      {properties === null ? (
        <div className="border-border rounded-md border" aria-hidden="true">
          <div className="bg-muted m-3 h-24 animate-pulse rounded" />
        </div>
      ) : view.type === "board" ? (
        <DatabaseBoardView
          pages={childPages}
          properties={properties}
          columns={columns}
          filters={view.filters}
          sort={view.sort}
          boardGroupKey={view.boardGroupKey}
          visibleProperties={view.visibleProperties}
          onSettingsChange={handleSettingsChange}
          onPropertiesChange={handlePropertiesChange}
          onAddPage={handleAddPage}
          onReorderPage={handleReorderPage}
        />
      ) : view.type === "calendar" ? (
        <DatabaseCalendarView
          pages={childPages}
          properties={properties}
          columns={columns}
          filters={view.filters}
          dateKey={view.dateKey}
          onSettingsChange={handleSettingsChange}
          onPropertiesChange={handlePropertiesChange}
          onAddPage={handleAddPage}
        />
      ) : view.type === "gallery" ? (
        <DatabaseGalleryView
          pages={childPages}
          properties={properties}
          columns={columns}
          filters={view.filters}
          sort={view.sort}
          visibleProperties={view.visibleProperties}
          onSettingsChange={handleSettingsChange}
          onAddPage={handleAddPage}
        />
      ) : (
        <TableView
          pages={childPages}
          properties={properties}
          columns={columns}
          filters={view.filters}
          sort={view.sort}
          groupKey={view.groupKey}
          aggregates={view.aggregates}
          onSettingsChange={handleSettingsChange}
          onPropertiesChange={handlePropertiesChange}
          onAddPage={handleAddPage}
        />
      )}
    </ViewTabs>
  );
}
