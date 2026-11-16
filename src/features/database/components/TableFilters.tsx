import { Filter, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePageTitleOf } from "@/features/database/relationHooks";
import {
  operatorNeedsValue,
  operatorsForType,
  TITLE_FILTER_KEY,
  type DerivedColumn,
  type FilterOperator,
  type TableFilter,
} from "@/features/database/tableUtils";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import { relationTargetIds } from "@/lib/relations";
import type { PageProperty } from "@/types/entities";

interface TableFiltersProps {
  columns: DerivedColumn[];
  /** The rows' values; a relation filter offers the pages the column points at. */
  properties: PageProperty[];
  filters: TableFilter[];
  onChange: (filters: TableFilter[]) => void;
}

const OPERATOR_LABELS: Record<FilterOperator, MessageKey> = {
  contains: "filter.contains",
  equals: "filter.equals",
  notEquals: "filter.notEquals",
  gt: "filter.gt",
  lt: "filter.lt",
  isEmpty: "filter.isEmpty",
  isNotEmpty: "filter.isNotEmpty",
  checked: "filter.checked",
  unchecked: "filter.unchecked",
};

const FIELD_CLASS =
  "border-border focus-visible:border-ring rounded-md border bg-transparent px-2 py-1 text-sm outline-none";

export function TableFilters({ columns, properties, filters, onChange }: TableFiltersProps) {
  const t = useT();

  // A stored filter can name a column that has since disappeared; it stays visible so it can be removed.
  const isMissingColumn = (key: string) =>
    key !== TITLE_FILTER_KEY && !columns.some((column) => column.key === key);

  const typeOf = (key: string) =>
    key === TITLE_FILTER_KEY ? "title" : (columns.find((c) => c.key === key)?.type ?? "text");

  function update(id: string, changes: Partial<TableFilter>) {
    onChange(filters.map((f) => (f.id === id ? { ...f, ...changes } : f)));
  }

  function changeField(filter: TableFilter, key: string) {
    // The new field may not support the current operator, so reset to its first one.
    const [operator] = operatorsForType(typeOf(key));
    update(filter.id, { key, operator, value: "" });
  }

  function addFilter() {
    onChange([
      ...filters,
      { id: crypto.randomUUID(), key: TITLE_FILTER_KEY, operator: "contains", value: "" },
    ]);
  }

  return (
    <fieldset
      className="mb-2 flex min-w-0 flex-col gap-2 border-0 p-0"
      aria-label={t("filter.group")}
    >
      {filters.map((filter) => {
        const type = typeOf(filter.key);
        return (
          <div key={filter.id} className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t("filter.field")}
              value={filter.key}
              onChange={(e) => changeField(filter, e.target.value)}
              className={FIELD_CLASS}
            >
              <option value={TITLE_FILTER_KEY}>{t("filter.name")}</option>
              {columns.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.key}
                </option>
              ))}
              {isMissingColumn(filter.key) && <option value={filter.key}>{filter.key}</option>}
            </select>
            <select
              aria-label={t("filter.operator")}
              value={filter.operator}
              onChange={(e) =>
                update(filter.id, { operator: e.target.value as FilterOperator })
              }
              className={FIELD_CLASS}
            >
              {operatorsForType(type).map((operator) => (
                <option key={operator} value={operator}>
                  {t(OPERATOR_LABELS[operator])}
                </option>
              ))}
            </select>
            {operatorNeedsValue(filter.operator) && type === "relation" && (
              <RelationFilterValue
                value={filter.value}
                pageIds={relationTargetIds(properties, filter.key)}
                onChange={(value) => update(filter.id, { value })}
              />
            )}
            {operatorNeedsValue(filter.operator) && type !== "relation" && (
              <input
                aria-label={t("filter.value")}
                type={type === "number" ? "number" : type === "date" ? "date" : "text"}
                value={filter.value}
                dir="auto"
                onChange={(e) => update(filter.id, { value: e.target.value })}
                className={`${FIELD_CLASS} min-w-32`}
              />
            )}
            <button
              type="button"
              aria-label={t("filter.remove")}
              onClick={() => onChange(filters.filter((f) => f.id !== filter.id))}
              className="text-muted-foreground hover:text-foreground flex size-7 items-center justify-center rounded-md"
            >
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={addFilter}
      >
        {filters.length === 0 ? <Filter className="size-3.5" /> : <Plus className="size-3.5" />}
        {t(filters.length === 0 ? "filter.add" : "filter.addAnother")}
      </Button>
    </fieldset>
  );
}

interface RelationFilterValueProps {
  value: string;
  pageIds: string[];
  onChange: (value: string) => void;
}

/** A relation is filtered by one page, picked from the pages the column points at. */
function RelationFilterValue({ value, pageIds, onChange }: RelationFilterValueProps) {
  const t = useT();
  const titleOf = usePageTitleOf();
  const choices = pageIds.flatMap((id) => {
    const title = titleOf(id);
    return title === null ? [] : [{ id, title }];
  });
  // A saved choice whose page was deleted stays visible, so the filter can be changed or removed.
  const isStale = value !== "" && !choices.some((choice) => choice.id === value);

  return (
    <select
      aria-label={t("filter.value")}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${FIELD_CLASS} min-w-32`}
    >
      <option value="">{t("filter.choosePage")}</option>
      {choices.map((choice) => (
        <option key={choice.id} value={choice.id}>
          {choice.title}
        </option>
      ))}
      {isStale && <option value={value}>{t("relation.unavailable")}</option>}
    </select>
  );
}
