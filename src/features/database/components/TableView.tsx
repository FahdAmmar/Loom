import { ChevronDown, ChevronUp, ChevronsUpDown, Plus } from "lucide-react";
import { Fragment, useState } from "react";
import { Link } from "react-router";

import * as propertiesApi from "@/api/pageProperties";
import { NoSubpages } from "@/features/database/components/NoSubpages";
import { TableAggregates } from "@/features/database/components/TableAggregates";
import { TableFilters } from "@/features/database/components/TableFilters";
import { usePropertiesForSorting } from "@/features/database/relationHooks";
import {
  filterPages,
  groupPagesByColumn,
  sortPagesByColumn,
  type AggregateKind,
  type DerivedColumn,
  type TableFilter,
  type TableSort,
} from "@/features/database/tableUtils";
import type { DatabaseViewPatch } from "@/features/database/viewConfig";
import { useT } from "@/i18n/useT";
import { PropertyValueInput } from "@/features/pages/components/PageProperties";
import { PROPERTY_TYPE_OPTIONS } from "@/lib/properties";
import { getUrlHost } from "@/lib/url";
import { cn } from "@/lib/utils";
import type { Page, PageProperty, PagePropertyType } from "@/types/entities";

interface TableViewProps {
  pages: Page[];
  properties: PageProperty[];
  columns: DerivedColumn[];
  /** Filters, sort and grouping belong to the active view, which the block stores. */
  filters: TableFilter[];
  sort: TableSort | null;
  groupKey: string;
  aggregates: Record<string, AggregateKind>;
  onSettingsChange: (patch: DatabaseViewPatch) => void;
  onPropertiesChange: (next: PageProperty[]) => void;
  onAddPage: () => void;
}

export function TableView({
  pages,
  properties,
  columns,
  filters,
  sort,
  groupKey,
  aggregates,
  onSettingsChange,
  onPropertiesChange,
  onAddPage,
}: TableViewProps) {
  const t = useT();
  const [isAddingColumn, setAddingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState("");
  const [newColumnType, setNewColumnType] = useState<PagePropertyType>("text");
  const sortableProperties = usePropertiesForSorting(properties);

  function toggleSort(column: DerivedColumn) {
    if (sort?.key !== column.key)
      onSettingsChange({ sort: { key: column.key, direction: "asc" } });
    else if (sort.direction === "asc")
      onSettingsChange({ sort: { key: column.key, direction: "desc" } });
    else onSettingsChange({ sort: null }); // third click clears back to the original order
  }

  async function handleCellChange(property: PageProperty, value: PageProperty["value"]) {
    onPropertiesChange(properties.map((p) => (p.id === property.id ? { ...p, value } : p)));
    await propertiesApi.updatePropertyValue(property.id, value);
  }

  async function handleCreateCellValue(page: Page, column: DerivedColumn) {
    const created = await propertiesApi.addProperty(page.id, column.key, column.type);
    onPropertiesChange([...properties, created]);
  }

  async function handleAddColumn() {
    const trimmed = newColumnName.trim();
    if (!trimmed || pages.length === 0) return;
    const created = await propertiesApi.addPropertyToPages(
      pages.map((p) => p.id),
      trimmed,
      newColumnType,
    );
    onPropertiesChange([...properties, ...created]);
    setNewColumnName("");
    setNewColumnType("text");
    setAddingColumn(false);
  }

  if (pages.length === 0) return <NoSubpages onAddPage={onAddPage} />;

  const sortColumn = columns.find((c) => c.key === sort?.key);
  const filtered = filterPages(pages, properties, columns, filters);
  const rows =
    sort && sortColumn
      ? sortPagesByColumn(filtered, sortableProperties, sortColumn, sort.direction)
      : filtered;
  // A stored column can disappear (its last row was deleted); the setting is then ignored, not lost.
  const groupColumn = columns.find((c) => c.key === groupKey);
  const groups = groupColumn ? groupPagesByColumn(rows, sortableProperties, groupColumn) : null;

  function groupLabel(value: PageProperty["value"], column: DerivedColumn): string {
    if (value === null) return t("group.empty");
    if (column.type === "checkbox") return value ? t("group.checked") : t("group.unchecked");
    if (column.type === "url" && typeof value === "string") return getUrlHost(value);
    return String(value);
  }

  function renderRow(page: Page) {
    return (
      <tr key={page.id} className="border-border border-b last:border-b-0">
        <td className="px-3 py-1.5">
          <Link
            viewTransition
            to={`/w/${page.workspaceId}/p/${page.id}`}
            className="text-foreground hover:underline"
          >
            {page.title || t("common.untitled")}
          </Link>
        </td>
        {columns.map((column) => {
          const property = properties.find((p) => p.pageId === page.id && p.key === column.key);
          return (
            <td key={column.key} className="border-border border-s px-3 py-1.5">
              {property ? (
                <PropertyValueInput
                  property={property}
                  onChange={(v) => handleCellChange(property, v)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => handleCreateCellValue(page, column)}
                  aria-label={t("table.setValueFor", { column: column.key, page: page.title })}
                  className="text-text-faint hover:text-foreground text-xs"
                >
                  {t("table.setValue")}
                </button>
              )}
            </td>
          );
        })}
        <td className="border-border border-s" aria-hidden="true" />
      </tr>
    );
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-start gap-3">
        <TableFilters
          columns={columns}
          properties={properties}
          filters={filters}
          onChange={(next) => onSettingsChange({ filters: next })}
        />
        {columns.length > 0 && (
          <label className="text-muted-foreground flex items-center gap-2 text-xs">
            {t("group.by")}
            <select
              value={groupColumn ? groupKey : ""}
              onChange={(e) => onSettingsChange({ groupKey: e.target.value })}
              className="border-border rounded border bg-transparent px-1.5 py-1 text-xs"
            >
              <option value="">{t("group.none")}</option>
              {columns.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.key}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="border-border overflow-x-auto rounded-md border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-border border-b">
              <th
                scope="col"
                className="text-muted-foreground px-3 py-2 text-start font-medium"
              >
                {t("filter.name")}
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className="text-muted-foreground border-border border-s px-3 py-2 text-start font-medium"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(column)}
                    className="hover:text-foreground flex items-center gap-1"
                  >
                    {column.key}
                    {sort?.key === column.key ? (
                      sort.direction === "asc" ? (
                        <ChevronUp className="size-3.5" />
                      ) : (
                        <ChevronDown className="size-3.5" />
                      )
                    ) : (
                      <ChevronsUpDown className="text-text-faint size-3.5" />
                    )}
                  </button>
                </th>
              ))}
              <th scope="col" className="border-border border-s px-2 py-2">
                {isAddingColumn ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      value={newColumnName}
                      onChange={(e) => setNewColumnName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddColumn()}
                      placeholder={t("properties.name")}
                      dir="auto"
                      className="border-border w-24 rounded border bg-transparent px-1.5 py-1 text-xs font-normal outline-none"
                    />
                    <select
                      value={newColumnType}
                      onChange={(e) => setNewColumnType(e.target.value as PagePropertyType)}
                      className="border-border rounded border bg-transparent px-1 py-1 text-xs font-normal"
                    >
                      {PROPERTY_TYPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {t(option.label)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddColumn}
                      disabled={!newColumnName.trim()}
                      className={cn(
                        "text-xs font-medium",
                        newColumnName.trim() ? "text-primary" : "text-text-faint",
                      )}
                    >
                      {t("common.add")}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddingColumn(true)}
                    aria-label={t("table.addColumn")}
                    title={t("table.addColumn")}
                    className="text-text-faint hover:text-foreground flex size-6 items-center justify-center rounded"
                  >
                    <Plus className="size-3.5" />
                  </button>
                )}
              </th>
            </tr>
          </thead>
          <tbody>
            {groups
              ? groups.map((group) => (
                  <Fragment key={group.value === null ? "__empty" : `v:${String(group.value)}`}>
                    <tr className="bg-muted/60 border-border border-b">
                      <th
                        scope="rowgroup"
                        colSpan={columns.length + 2}
                        className="text-foreground px-3 py-1.5 text-start text-xs font-semibold"
                      >
                        {groupLabel(group.value, groupColumn!)}
                        <span className="text-text-faint ms-2 font-normal">
                          {t(group.pages.length === 1 ? "group.countOne" : "group.count", {
                            count: group.pages.length,
                          })}
                        </span>
                      </th>
                    </tr>
                    {group.pages.map(renderRow)}
                  </Fragment>
                ))
              : rows.map(renderRow)}
          </tbody>
          {rows.length > 0 && (
            <TableAggregates
              rows={rows}
              properties={properties}
              columns={columns}
              aggregates={aggregates}
              onChange={(next) => onSettingsChange({ aggregates: next })}
            />
          )}
        </table>
        {rows.length === 0 && (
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
        <button
          type="button"
          onClick={onAddPage}
          className="text-text-faint hover:text-foreground hover:bg-accent flex w-full items-center gap-1.5 px-3 py-2 text-xs"
        >
          <Plus className="size-3.5" />
          {t("page.new")}
        </button>
      </div>
    </div>
  );
}
