import type { Announcements, ScreenReaderInstructions } from "@dnd-kit/core";

import { dateFromDropId } from "@/features/database/calendarUtils";
import type { MessageKey, MessageParams } from "@/i18n";

type Translate = (key: MessageKey, params?: MessageParams) => string;

/**
 * What a screen reader hears while a chip is dragged. Chips are dragged by page id and dropped on a
 * day or on the "No date" tray, so titles and dates are looked up in the calendar as it is drawn now.
 * `labelOfDate` writes a date key as the locale does (`null`: "No date").
 */
export function buildCalendarAnnouncements(
  getTitle: (pageId: string) => string,
  getDate: (pageId: string) => string | null,
  labelOfDate: (dateKey: string | null) => string,
  t: Translate,
): Announcements {
  // Where the page is now, which is where it stays when the move is cancelled.
  const sayWhereItIs = (key: MessageKey, activeId: string | number) =>
    t(key, {
      title: getTitle(String(activeId)),
      date: labelOfDate(getDate(String(activeId))),
    });

  const sayOver = (key: MessageKey, activeId: string | number, overId: string | number) => {
    const target = dateFromDropId(overId);
    if (target === undefined) return undefined;
    return t(key, { title: getTitle(String(activeId)), date: labelOfDate(target) });
  };

  return {
    onDragStart: ({ active }) => sayWhereItIs("calendarView.pickedUp", active.id),
    onDragOver: ({ active, over }) =>
      over ? sayOver("calendarView.overDay", active.id, over.id) : undefined,
    onDragEnd: ({ active, over }) =>
      (over && sayOver("calendarView.dropped", active.id, over.id)) ??
      sayWhereItIs("calendarView.cancelled", active.id),
    onDragCancel: ({ active }) => sayWhereItIs("calendarView.cancelled", active.id),
  };
}

export function buildCalendarInstructions(t: Translate): ScreenReaderInstructions {
  return { draggable: t("calendarView.instructions") };
}
