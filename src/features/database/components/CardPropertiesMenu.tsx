import { SlidersHorizontal } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DerivedColumn } from "@/features/database/tableUtils";
import { useT } from "@/i18n/useT";

interface CardPropertiesMenuProps {
  /** The properties that can be shown on a card. */
  columns: DerivedColumn[];
  /** The names of the ones shown now. */
  visible: string[];
  /** Once this many are shown the others cannot be switched on. No limit when left out. */
  max?: number;
  onToggle: (name: string, shown: boolean) => void;
}

/** Which properties a card shows next to its title; the board and the gallery share it. */
export function CardPropertiesMenu({
  columns,
  visible,
  max,
  onToggle,
}: CardPropertiesMenuProps) {
  const t = useT();
  const shownCount = columns.filter((column) => visible.includes(column.key)).length;
  const isFull = max !== undefined && shownCount >= max;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex items-center gap-1.5 rounded px-1 py-1 text-xs outline-none focus-visible:ring-2"
        >
          <SlidersHorizontal className="size-3.5" />
          {t("view.cardProperties")}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {max !== undefined && (
          <DropdownMenuLabel className="text-text-faint text-xs font-normal">
            {t("view.cardPropertiesLimit", { count: max })}
          </DropdownMenuLabel>
        )}
        {columns.map((column) => {
          const isShown = visible.includes(column.key);
          return (
            <DropdownMenuCheckboxItem
              key={column.key}
              checked={isShown}
              // A full card can still lose a property; it just cannot gain another.
              disabled={isFull && !isShown}
              onCheckedChange={(shown) => onToggle(column.key, shown)}
              // Stay open, so several properties can be switched in one go.
              onSelect={(event) => event.preventDefault()}
            >
              {column.key}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
