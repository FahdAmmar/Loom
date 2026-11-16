import { scrollToBlock } from "@/features/editor/scrollToBlock";
import type { OutlineItem } from "@/lib/outline";
import { cn } from "@/lib/utils";

const INDENT_PX = 12;

interface OutlineListProps {
  items: OutlineItem[];
  /** The heading the reader is in, marked with `aria-current`. */
  activeId: string | null;
  id?: string;
}

/** The heading list shared by the "On this page" panel and the table-of-contents block. */
export function OutlineList({ items, activeId, id }: OutlineListProps) {
  const topLevel = Math.min(...items.map((item) => item.level));

  return (
    <ol id={id} className="flex flex-col gap-0.5 px-2 pb-2">
      {items.map((item) => {
        const isActive = item.blockId === activeId;
        return (
          <li key={item.blockId}>
            <button
              type="button"
              aria-current={isActive ? "location" : undefined}
              onClick={() => scrollToBlock(item.blockId)}
              style={{ paddingInlineStart: 8 + (item.level - topLevel) * INDENT_PX }}
              className={cn(
                "hover:bg-accent hover:text-accent-foreground w-full truncate rounded-md border-s-2 py-1.5 pe-2 text-start text-sm transition-colors",
                isActive
                  ? "border-primary text-foreground font-medium"
                  : "text-muted-foreground border-transparent",
              )}
            >
              {item.text}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
