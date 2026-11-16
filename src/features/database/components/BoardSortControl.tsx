import { ArrowDown, ArrowUp } from "lucide-react";

import type { BoardSort } from "@/features/database/boardUtils";
import { FIELD_CLASS } from "@/features/database/components/fieldClass";
import type { DerivedColumn, TableSort } from "@/features/database/tableUtils";
import { useT } from "@/i18n/useT";

interface BoardSortControlProps {
  columns: DerivedColumn[];
  /** The sort the board applies now; `null` is page order. */
  sort: BoardSort | null;
  onChange: (sort: TableSort | null) => void;
}

/** Picks the property the cards of every column are sorted by, and whether it runs up or down. */
export function BoardSortControl({ columns, sort, onChange }: BoardSortControlProps) {
  const t = useT();
  const direction = sort?.direction ?? "asc";
  const DirectionIcon = direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <div className="flex items-center gap-1.5">
      <label className="text-muted-foreground flex items-center gap-2 text-xs">
        {t("boardView.sortBy")}
        <select
          value={sort?.column.key ?? ""}
          onChange={(event) =>
            onChange(event.target.value ? { key: event.target.value, direction } : null)
          }
          className={FIELD_CLASS}
        >
          <option value="">{t("boardView.sortNone")}</option>
          {columns.map((column) => (
            <option key={column.key} value={column.key}>
              {column.key}
            </option>
          ))}
        </select>
      </label>
      {sort && (
        <button
          type="button"
          onClick={() =>
            onChange({ key: sort.column.key, direction: direction === "asc" ? "desc" : "asc" })
          }
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex items-center gap-1 rounded px-1 py-1 text-xs outline-none focus-visible:ring-2"
        >
          <DirectionIcon className="size-3.5" aria-hidden="true" />
          {t(direction === "asc" ? "boardView.ascending" : "boardView.descending")}
        </button>
      )}
    </div>
  );
}
