import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, MoreHorizontal } from "lucide-react";
import { Link } from "react-router";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import type { Page } from "@/types/entities";

const CARD_CLASS = "border-border bg-card text-card-foreground rounded-md border shadow-xs";
const ICON_BUTTON_CLASS =
  "text-text-faint hover:text-foreground focus-visible:ring-ring flex size-7 shrink-0 items-center justify-center rounded outline-none focus-visible:ring-2 disabled:opacity-50";

/** A column a card can be moved to, as the "Move to…" menu lists it. */
export interface MoveChoice {
  id: string;
  value: string | null;
  label: string;
}

interface CardFaceProps {
  page: Page;
  /** The chosen extra properties, already written out ("Owner: Sara"). */
  details: string[];
}

/** What a card shows: icon, title and details. Also drawn under the pointer while it is dragged. */
export function BoardCardFace({ page, details }: CardFaceProps) {
  const t = useT();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-foreground flex items-center gap-1.5 text-sm" dir="auto">
        {page.icon && <span aria-hidden="true">{page.icon}</span>}
        <span className="min-w-0 break-words">{page.title || t("common.untitled")}</span>
      </span>
      {details.map((detail) => (
        <span key={detail} className="text-muted-foreground truncate text-xs" dir="auto">
          {detail}
        </span>
      ))}
    </div>
  );
}

/** The card being carried: the same face, lifted. */
export function BoardCardPreview({ page, details }: CardFaceProps) {
  return (
    <div className={cn(CARD_CLASS, "flex items-start gap-1 p-2 shadow-md")}>
      <GripVertical className="text-text-faint mt-1 size-4 shrink-0" aria-hidden="true" />
      <BoardCardFace page={page} details={details} />
    </div>
  );
}

/** The "Move up" and "Move down" menu items, the keyboard way to place a card in its column. */
export interface ReorderControls {
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** A reorder is being saved; the next one waits for it, so dragging and the items are off. */
  isSaving: boolean;
  onStep: (step: -1 | 1) => void;
}

interface BoardCardProps extends CardFaceProps {
  choices: MoveChoice[];
  currentColumnId: string;
  /** A move of this page is still being saved. */
  isMoving: boolean;
  onMove: (value: string | null) => void;
  /** `null` when the board is sorted: the sort decides the order, not the reader. */
  reorder: ReorderControls | null;
}

export function BoardCard({
  page,
  details,
  choices,
  currentColumnId,
  isMoving,
  onMove,
  reorder,
}: BoardCardProps) {
  const t = useT();
  const title = page.title || t("common.untitled");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: page.id,
    disabled: isMoving || reorder?.isSaving === true,
  });

  function handleMoveTo(columnId: string) {
    const choice = choices.find((candidate) => candidate.id === columnId);
    if (choice) onMove(choice.value);
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        CARD_CLASS,
        "flex items-start gap-0.5 p-1.5 motion-reduce:transition-none!",
        isDragging && "opacity-40",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t("boardView.dragCard", { title })}
        className={cn(ICON_BUTTON_CLASS, "mt-px cursor-grab touch-none active:cursor-grabbing")}
      >
        <GripVertical className="size-4" />
      </button>
      <Link
        viewTransition
        to={`/w/${page.workspaceId}/p/${page.id}`}
        className="focus-visible:ring-ring min-w-0 flex-1 rounded py-1 outline-none hover:underline focus-visible:ring-2"
      >
        <BoardCardFace page={page} details={details} />
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={isMoving}
            aria-label={t("boardView.moveCard", { title })}
            className={ICON_BUTTON_CLASS}
          >
            <MoreHorizontal className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            aria-label={t("boardView.moveTo")}
            value={currentColumnId}
            onValueChange={handleMoveTo}
          >
            <DropdownMenuLabel>{t("boardView.moveTo")}</DropdownMenuLabel>
            {choices.map((choice) => (
              <DropdownMenuRadioItem key={choice.id} value={choice.id}>
                {choice.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {reorder && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!reorder.canMoveUp || reorder.isSaving}
                onSelect={() => reorder.onStep(-1)}
              >
                <ArrowUp className="size-3.5" aria-hidden="true" />
                {t("boardView.moveUp")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!reorder.canMoveDown || reorder.isSaving}
                onSelect={() => reorder.onStep(1)}
              >
                <ArrowDown className="size-3.5" aria-hidden="true" />
                {t("boardView.moveDown")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
