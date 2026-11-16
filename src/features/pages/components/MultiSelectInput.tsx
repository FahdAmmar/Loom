import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/i18n/useT";
import { getMultiSelectOptions, normalizeMultiValue, toggleMultiValue } from "@/lib/properties";
import type { PageProperty } from "@/types/entities";

interface MultiSelectInputProps {
  property: PageProperty;
  onChange: (value: string[] | null) => void;
}

/** The chosen options as chips; a menu of checkboxes switches each one on or off. */
export function MultiSelectInput({ property, onChange }: MultiSelectInputProps) {
  const t = useT();
  const options = getMultiSelectOptions(property);
  const chosen = normalizeMultiValue(property.value, options);
  const label = t("properties.choicesFor", { name: property.key });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={chosen.length > 0 ? `${label}: ${chosen.join(", ")}` : label}
          className="focus-visible:ring-ring flex min-h-6 w-full min-w-0 flex-wrap items-center gap-1 rounded text-start text-sm outline-none focus-visible:ring-2"
        >
          {chosen.length === 0 ? (
            <span className="text-text-faint">{t("properties.empty")}</span>
          ) : (
            chosen.map((choice) => (
              <span
                key={choice}
                dir="auto"
                className="bg-muted text-muted-foreground max-w-full truncate rounded-full px-2 py-0.5 text-xs"
              >
                {choice}
              </span>
            ))
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto"
      >
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option}
            checked={chosen.includes(option)}
            onCheckedChange={() => onChange(toggleMultiValue(property.value, option, options))}
            // Stay open, so several choices can be switched in one go.
            onSelect={(event) => event.preventDefault()}
          >
            {option}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
