import type { Announcements, ScreenReaderInstructions } from "@dnd-kit/core";

import {
  findColumnOfPage,
  findDropColumn,
  isBoardColumnId,
  type PageBoardColumn,
} from "@/features/database/boardUtils";
import type { MessageKey, MessageParams } from "@/i18n";

type Translate = (key: MessageKey, params?: MessageParams) => string;

/**
 * What a screen reader hears while a card is dragged. Cards are dragged by page id and dropped on
 * a column or on another card, so the titles and the columns are looked up in the board as it is
 * drawn right now. Over a card of its own column, a card that can be reordered says its place.
 */
export function buildBoardAnnouncements(
  getColumns: () => PageBoardColumn[],
  columnLabel: (column: PageBoardColumn) => string,
  untitled: string,
  t: Translate,
  canReorder: () => boolean,
): Announcements {
  const titleOf = (pageId: string) =>
    getColumns()
      .flatMap((column) => column.pages)
      .find((page) => page.id === pageId)?.title || untitled;

  const currentColumn = (activeId: string | number) =>
    findColumnOfPage(getColumns(), String(activeId));

  const say = (
    columnKey: MessageKey,
    positionKey: MessageKey,
    activeId: string | number,
    overId: string | number | undefined,
  ): string | undefined => {
    const column = findDropColumn(getColumns(), overId);
    if (!column) return undefined;
    const params = { title: titleOf(String(activeId)), column: columnLabel(column) };

    const reordering =
      overId !== undefined &&
      canReorder() &&
      !isBoardColumnId(overId) &&
      currentColumn(activeId)?.id === column.id;
    if (!reordering) return t(columnKey, params);

    const position = column.pages.findIndex((page) => page.id === String(overId)) + 1;
    return t(positionKey, { ...params, position, total: column.pages.length });
  };

  // Where the page is now, which is where it stays when the move is cancelled.
  const sayInCurrentColumn = (key: MessageKey, activeId: string | number) => {
    const column = currentColumn(activeId);
    return column
      ? t(key, { title: titleOf(String(activeId)), column: columnLabel(column) })
      : undefined;
  };

  return {
    onDragStart: ({ active }) => sayInCurrentColumn("boardView.pickedUp", active.id),
    onDragOver: ({ active, over }) =>
      say("boardView.overColumn", "boardView.overPosition", active.id, over?.id),
    onDragEnd: ({ active, over }) =>
      over
        ? say("boardView.dropped", "boardView.droppedPosition", active.id, over.id)
        : sayInCurrentColumn("boardView.cancelled", active.id),
    onDragCancel: ({ active }) => sayInCurrentColumn("boardView.cancelled", active.id),
  };
}

export function buildBoardInstructions(t: Translate): ScreenReaderInstructions {
  return { draggable: t("boardView.instructions") };
}
