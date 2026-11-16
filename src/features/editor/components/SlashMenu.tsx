import type { SlashCommandDef } from "@/features/editor/constants";
import { useT } from "@/i18n/useT";

interface SlashMenuProps {
  commands: SlashCommandDef[];
  activeIndex: number;
  coords: { x: number; y: number };
  onSelect: (command: SlashCommandDef) => void;
  onHoverIndex: (index: number) => void;
}

export function SlashMenu({
  commands,
  activeIndex,
  coords,
  onSelect,
  onHoverIndex,
}: SlashMenuProps) {
  const t = useT();
  return (
    // A native <select> can't render icon+label rows, can't be positioned at
    // the text cursor, and can't stay open while the user keeps typing a
    // filter query elsewhere — role="listbox" is the documented WAI-ARIA
    // pattern for exactly this kind of custom command menu.
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="listbox"
      aria-label={t("slash.label")}
      className="border-border bg-popover text-popover-foreground fixed z-50 max-h-72 w-56 overflow-y-auto rounded-md border p-1 shadow-md"
      style={{ left: coords.x, top: coords.y + 6 }}
    >
      {commands.length === 0 ? (
        <p className="text-muted-foreground px-2 py-1.5 text-sm">{t("slash.noMatch")}</p>
      ) : (
        commands.map((command, index) => {
          const Icon = command.icon;
          return (
            <button
              key={command.type}
              type="button"
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => onHoverIndex(index)}
              // mousedown (not click) fires before the editor's blur/selection change
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(command);
              }}
              className={
                "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-start text-sm " +
                (index === activeIndex
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground")
              }
            >
              <Icon className="size-3.5 shrink-0" />
              {t(command.labelKey)}
            </button>
          );
        })
      )}
    </div>
  );
}
