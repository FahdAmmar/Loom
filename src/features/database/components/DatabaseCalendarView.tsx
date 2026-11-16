import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useEffect, useMemo, useRef, useState } from "react";

import * as propertiesApi from "@/api/pageProperties";
import { todayDateKey } from "@/api/dailyNotes";
import { CalendarMonthNav } from "@/components/CalendarMonthNav";
import { Button } from "@/components/ui/button";
import { withPendingValues } from "@/features/database/boardUtils";
import {
  buildCalendarAnnouncements,
  buildCalendarInstructions,
} from "@/features/database/calendarAnnouncements";
import { createCalendarKeyboardCoordinates } from "@/features/database/calendarKeyboard";
import {
  buildCalendarMonth,
  dateColumns,
  dateFromDropId,
  nextFocusDate,
  pageDateKeys,
  resolveCalendarKey,
  type FocusKey,
} from "@/features/database/calendarUtils";
import { CalendarChipPreview } from "@/features/database/components/CalendarChip";
import { CalendarDayCell } from "@/features/database/components/CalendarDayCell";
import { ChangeDateDialog } from "@/features/database/components/ChangeDateDialog";
import { DayPagesDialog } from "@/features/database/components/DayPagesDialog";
import { FIELD_CLASS } from "@/features/database/components/fieldClass";
import { NoDateTray } from "@/features/database/components/NoDateTray";
import { NoSubpages } from "@/features/database/components/NoSubpages";
import { TableFilters } from "@/features/database/components/TableFilters";
import {
  savePropertyValue,
  type SavePropertyDeps,
} from "@/features/database/savePropertyValue";
import {
  filterPages,
  type DerivedColumn,
  type TableFilter,
} from "@/features/database/tableUtils";
import type { DatabaseViewPatch } from "@/features/database/viewConfig";
import { useToast } from "@/hooks/useToast";
import { localeFromDirection } from "@/i18n";
import { useT } from "@/i18n/useT";
import {
  dateFromKey,
  firstWeekday,
  formatDateKey,
  monthTitle,
  shiftMonth,
  toDateKey,
  weekdayName,
  weekdayOrder,
} from "@/lib/calendar";
import { useSettingsStore } from "@/stores/useSettingsStore";
import type { Page, PageProperty } from "@/types/entities";

interface DatabaseCalendarViewProps {
  pages: Page[];
  properties: PageProperty[];
  columns: DerivedColumn[];
  /** Filters and the date property belong to the view the block stores. */
  filters: TableFilter[];
  dateKey: string;
  onSettingsChange: (patch: DatabaseViewPatch) => void;
  onPropertiesChange: (next: PageProperty[]) => void;
  /** Creates a sub-page; `undefined` when there is nothing to add it to. */
  onAddPage: () => Promise<Page | undefined>;
  /** Today as a date key; the calendar opens on its month. The real today when left out. */
  todayKey?: string;
}

// A drop is decided by where the pointer is; a keyboard drag has no pointer, so the chip's box decides.
const detectDay: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  return underPointer.length > 0 ? underPointer : rectIntersection(args);
};

/**
 * The sub-pages of the database on a month grid, each on the day of its date property; pages with
 * no date wait in a tray under the grid. A day can be clicked to add a page dated on it, and a page
 * can be moved to another day by dragging (pointer or keyboard) or from its menu, so no one is left
 * with drag-only. A change shows on screen at once and goes back if saving fails.
 */
export function DatabaseCalendarView({
  pages,
  properties,
  columns,
  filters,
  dateKey: storedDateKey,
  onSettingsChange,
  onPropertiesChange,
  onAddPage,
  todayKey,
}: DatabaseCalendarViewProps) {
  const t = useT();
  const { toast } = useToast();
  const direction = useSettingsStore((s) => s.direction);
  const locale = localeFromDirection(direction);
  const isRtl = direction === "rtl";
  const weekStart = firstWeekday(locale);
  const today = todayKey ?? todayDateKey();

  const [month, setMonth] = useState(() => {
    const date = dateFromKey(today);
    return { year: date.getFullYear(), monthIndex: date.getMonth() };
  });
  const [focusKey, setFocusKey] = useState(today);
  const [pending, setPending] = useState<Record<string, string | null>>({});
  const [activePageId, setActivePageId] = useState<string | null>(null);
  // A page is being added on `dateKey`; `knownIds` are the pages that were there before it.
  const [adding, setAdding] = useState<{ dateKey: string; knownIds: Set<string> } | null>(null);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [dayListKey, setDayListKey] = useState<string | null>(null);
  // Said to screen readers after a change made from a menu or by adding; a drag has its own announcements.
  const [note, setNote] = useState("");

  const key = resolveCalendarKey(storedDateKey, columns);
  // A page that is being added exists for a moment before its date is saved; until then it is drawn
  // on the day it is added to, so it never shows in the "No date" tray on its way there.
  const newcomerDates = useMemo<Record<string, string>>(() => {
    if (!adding) return {};
    const newcomers = pages.filter((page) => !adding.knownIds.has(page.id));
    return Object.fromEntries(newcomers.map((page) => [page.id, adding.dateKey]));
  }, [pages, adding]);
  const shownProperties = useMemo(
    () => withPendingValues(properties, key, { ...newcomerDates, ...pending }, "date"),
    [properties, key, newcomerDates, pending],
  );
  const dates = useMemo(() => pageDateKeys(shownProperties, key), [shownProperties, key]);
  const model = useMemo(() => {
    const visible = filterPages(pages, shownProperties, columns, filters);
    return buildCalendarMonth(
      visible,
      shownProperties,
      key,
      month.year,
      month.monthIndex,
      weekStart,
    );
  }, [pages, shownProperties, columns, filters, key, month, weekStart]);

  // The day Tab lands on: the one last focused if it is in this month, else today, else the 1st.
  const firstOfMonth = toDateKey(month.year, month.monthIndex, 1);
  const monthPrefix = firstOfMonth.slice(0, 7);
  const activeKey = focusKey.startsWith(monthPrefix)
    ? focusKey
    : today.startsWith(monthPrefix)
      ? today
      : firstOfMonth;

  // Async saves and screen reader announcements must see the newest data, not the render they began in.
  const propertiesRef = useRef(properties);
  const pagesRef = useRef(pages);
  const datesRef = useRef(dates);
  const gridRef = useRef<HTMLTableElement>(null);
  const focusAfterRender = useRef(false);
  useEffect(() => {
    propertiesRef.current = properties;
    pagesRef.current = pages;
    datesRef.current = dates;
  });
  // Arrow keys can land on a day that only exists after the month has changed, so focus it once drawn.
  useEffect(() => {
    if (!focusAfterRender.current) return;
    focusAfterRender.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-date-key="${activeKey}"]`)?.focus();
  });

  const coordinateGetter = useMemo(() => createCalendarKeyboardCoordinates(), []);
  const sensors = useSensors(
    // 8px of movement first, so a click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    // "auto": a calendar taller than the screen scrolls to the next row at once.
    useSensor(KeyboardSensor, { coordinateGetter, scrollBehavior: "auto" }),
  );
  const accessibility = useMemo(
    () => ({
      announcements: buildCalendarAnnouncements(
        (pageId) =>
          pagesRef.current.find((page) => page.id === pageId)?.title || t("common.untitled"),
        (pageId) => datesRef.current.get(pageId) ?? null,
        (dateKeyOrNull) =>
          dateKeyOrNull ? formatDateKey(dateKeyOrNull, locale) : t("calendarView.noDate"),
        t,
      ),
      screenReaderInstructions: buildCalendarInstructions(t),
    }),
    [t, locale],
  );

  const saveDeps: SavePropertyDeps = {
    getProperties: () => propertiesRef.current,
    setProperties: (next) => {
      propertiesRef.current = next;
      onPropertiesChange(next);
    },
    addProperty: propertiesApi.addProperty,
    updatePropertyValue: propertiesApi.updatePropertyValue,
  };

  /** Saves a page's date, drawing the page on its new day meanwhile; rejects if saving fails. */
  async function setDate(pageId: string, value: string | null) {
    setPending((current) => ({ ...current, [pageId]: value }));
    try {
      await savePropertyValue(pageId, key, "date", value, saveDeps);
    } finally {
      setPending((current) => {
        const next = { ...current };
        delete next[pageId];
        return next;
      });
    }
  }

  async function reschedule(page: Page, value: string | null) {
    if (Object.hasOwn(pending, page.id)) return;
    if ((datesRef.current.get(page.id) ?? null) === value) return;
    try {
      await setDate(page.id, value);
      const title = page.title || t("common.untitled");
      setNote(
        value === null
          ? t("calendarView.cleared", { title })
          : t("calendarView.moved", { title, date: formatDateKey(value, locale) }),
      );
    } catch {
      toast(t("calendarView.moveFailed"), "error");
    }
  }

  /** One page is added at a time, so a page that appears can only be the one being added. */
  async function addPage(dateKey: string) {
    if (adding) return;
    setAdding({ dateKey, knownIds: new Set(pagesRef.current.map((page) => page.id)) });
    try {
      const page = await onAddPage();
      if (!page) return;
      try {
        await setDate(page.id, dateKey);
        setNote(t("calendarView.added", { date: formatDateKey(dateKey, locale) }));
      } catch {
        toast(t("calendarView.addDateFailed"), "error");
      }
    } catch {
      toast(t("calendarView.addFailed"), "error");
    } finally {
      setAdding(null);
    }
  }

  function goToToday() {
    const date = dateFromKey(today);
    setMonth({ year: date.getFullYear(), monthIndex: date.getMonth() });
    setFocusKey(today);
  }

  function handleNavigate(fromKey: string, pressed: FocusKey) {
    const next = nextFocusDate(fromKey, pressed, { weekStart, isRtl });
    const date = dateFromKey(next);
    setMonth({ year: date.getFullYear(), monthIndex: date.getMonth() });
    setFocusKey(next);
    focusAfterRender.current = true;
  }

  function handleDragStart({ active }: DragStartEvent) {
    setActivePageId(String(active.id));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActivePageId(null);
    const target = dateFromDropId(over?.id);
    const page = pages.find((candidate) => candidate.id === String(active.id));
    if (target === undefined || !page) return;
    void reschedule(page, target);
  }

  const isSaving = (pageId: string) =>
    Object.hasOwn(pending, pageId) || Object.hasOwn(newcomerDates, pageId);
  const reschedulingPage = pages.find((page) => page.id === reschedulingId) ?? null;
  const dayList = dayListKey
    ? model.weeks.flat().find((day) => day?.dateKey === dayListKey)
    : undefined;

  function openChangeDate(page: Page) {
    setDayListKey(null);
    setReschedulingId(page.id);
  }

  if (pages.length === 0) return <NoSubpages onAddPage={() => void onAddPage()} />;

  const choices = dateColumns(columns);
  if (choices.length === 0) {
    return (
      <div className="border-border flex flex-col items-center gap-2 rounded-md border border-dashed px-6 py-8 text-center">
        <p className="text-muted-foreground text-sm">{t("calendarView.noDateTitle")}</p>
        <p className="text-text-faint text-xs">{t("calendarView.noDateHint")}</p>
      </div>
    );
  }

  const title = monthTitle(month.year, month.monthIndex, locale);
  const weekdays = weekdayOrder(weekStart);
  const activePage = pages.find((page) => page.id === activePageId);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-start gap-3">
        <TableFilters
          columns={columns}
          properties={shownProperties}
          filters={filters}
          onChange={(next) => onSettingsChange({ filters: next })}
        />
        {choices.length > 1 && (
          <label className="text-muted-foreground flex items-center gap-2 text-xs">
            {t("calendarView.dateBy")}
            <select
              value={key}
              onChange={(event) => onSettingsChange({ dateKey: event.target.value })}
              className={FIELD_CLASS}
            >
              {choices.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.key}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="mb-2 flex items-center gap-2">
        <CalendarMonthNav
          size="md"
          className="w-64"
          title={title}
          onPrevious={() => setMonth(shiftMonth(month.year, month.monthIndex, -1))}
          onNext={() => setMonth(shiftMonth(month.year, month.monthIndex, 1))}
        />
        <Button type="button" variant="outline" size="sm" onClick={goToToday}>
          {t("calendarView.today")}
        </Button>
      </div>
      <output className="sr-only">{note}</output>
      <DndContext
        sensors={sensors}
        collisionDetection={detectDay}
        accessibility={accessibility}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActivePageId(null)}
      >
        <div className="overflow-x-auto pb-2">
          <table
            ref={gridRef}
            role="grid"
            aria-label={t("calendarView.grid", { month: title })}
            className="w-full min-w-[36rem] table-fixed border-collapse"
          >
            <thead>
              <tr>
                {weekdays.map((weekday) => (
                  <th
                    key={weekday}
                    scope="col"
                    className="text-text-faint py-1 text-xs font-normal"
                  >
                    <span aria-hidden="true">{weekdayName(weekday, locale, "short")}</span>
                    <span className="sr-only">{weekdayName(weekday, locale, "long")}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {model.weeks.map((week) => (
                <tr key={week.find((day) => day)?.dateKey}>
                  {week.map((day, index) =>
                    day ? (
                      <CalendarDayCell
                        key={day.dateKey}
                        day={day}
                        locale={locale}
                        isToday={day.dateKey === today}
                        isActive={day.dateKey === activeKey}
                        isAdding={adding !== null}
                        isSaving={isSaving}
                        onFocusDay={setFocusKey}
                        onNavigate={handleNavigate}
                        onAddPage={(dateKey) => void addPage(dateKey)}
                        onShowAll={setDayListKey}
                        onChangeDate={openChangeDate}
                        onClearDate={(page) => void reschedule(page, null)}
                      />
                    ) : (
                      <td
                        key={`blank-${weekdays[index]}`}
                        aria-hidden="true"
                        className="border-border bg-muted/30 border"
                      />
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {model.elsewhere > 0 && (
          <p className="text-text-faint mt-1 text-xs">
            {t(model.elsewhere === 1 ? "calendarView.elsewhereOne" : "calendarView.elsewhere", {
              count: model.elsewhere,
            })}
          </p>
        )}
        <NoDateTray pages={model.undated} isSaving={isSaving} onChangeDate={openChangeDate} />
        <DragOverlay>{activePage && <CalendarChipPreview page={activePage} />}</DragOverlay>
      </DndContext>
      <DayPagesDialog
        dateLabel={dayList ? formatDateKey(dayList.dateKey, locale) : ""}
        pages={dayList?.pages ?? null}
        isSaving={isSaving}
        onChangeDate={openChangeDate}
        onClearDate={(page) => {
          setDayListKey(null);
          void reschedule(page, null);
        }}
        onClose={() => setDayListKey(null)}
      />
      <ChangeDateDialog
        page={reschedulingPage}
        currentDate={reschedulingPage ? (dates.get(reschedulingPage.id) ?? "") : ""}
        onSave={(page, dateKey) => {
          setReschedulingId(null);
          void reschedule(page, dateKey);
        }}
        onClose={() => setReschedulingId(null)}
      />
    </div>
  );
}
