import {
  aggregate,
  aggregatesForType,
  columnValues,
  effectiveAggregate,
  formatAggregate,
  type AggregateKind,
  type DerivedColumn,
} from "@/features/database/tableUtils";
import { localeFromDirection, type MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/stores/useSettingsStore";
import type { Page, PageProperty } from "@/types/entities";

const AGGREGATE_LABEL_KEYS = {
  none: "aggregate.none",
  count: "aggregate.count",
  empty: "aggregate.empty",
  sum: "aggregate.sum",
  average: "aggregate.average",
  min: "aggregate.min",
  max: "aggregate.max",
  percentChecked: "aggregate.percentChecked",
} as const satisfies Record<AggregateKind, MessageKey>;

interface TableAggregatesProps {
  /** The rows on screen (after filters and sort): the summaries follow them. */
  rows: Page[];
  properties: PageProperty[];
  columns: DerivedColumn[];
  aggregates: Record<string, AggregateKind>;
  onChange: (next: Record<string, AggregateKind>) => void;
}

/** The footer of a table view: the row count, and a summary a person can pick under each column. */
export function TableAggregates({
  rows,
  properties,
  columns,
  aggregates,
  onChange,
}: TableAggregatesProps) {
  const t = useT();
  const locale = useSettingsStore((s) => localeFromDirection(s.direction));

  function choose(column: DerivedColumn, kind: AggregateKind) {
    const { [column.key]: _previous, ...others } = aggregates;
    onChange(kind === "none" ? others : { ...others, [column.key]: kind });
  }

  return (
    <tfoot>
      <tr className="border-border bg-muted/30 border-t">
        <th scope="row" className="text-text-faint px-3 py-1.5 text-start text-xs font-normal">
          {t(rows.length === 1 ? "group.countOne" : "group.count", { count: rows.length })}
        </th>
        {columns.map((column) => {
          const kind = effectiveAggregate(aggregates[column.key], column.type);
          const result =
            kind === "none"
              ? null
              : formatAggregate(
                  kind,
                  aggregate(columnValues(rows, properties, column.key), kind),
                  locale,
                );
          return (
            <td key={column.key} className="border-border border-s px-3 py-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <select
                  aria-label={t("aggregate.label", { column: column.key })}
                  value={kind}
                  onChange={(e) => choose(column, e.target.value as AggregateKind)}
                  className={cn(
                    "hover:text-foreground -ms-1 cursor-pointer rounded bg-transparent py-0.5 text-xs",
                    kind === "none" ? "text-text-faint" : "text-muted-foreground",
                  )}
                >
                  {aggregatesForType(column.type).map((option) => (
                    <option key={option} value={option}>
                      {t(AGGREGATE_LABEL_KEYS[option])}
                    </option>
                  ))}
                </select>
                {result !== null && (
                  <span className="text-foreground font-medium tabular-nums">{result}</span>
                )}
              </div>
            </td>
          );
        })}
        <td className="border-border border-s" aria-hidden="true" />
      </tr>
    </tfoot>
  );
}
