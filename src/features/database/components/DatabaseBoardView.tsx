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
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  type SortingStrategy,
} from "@dnd-kit/sortable";
import { useEffect, useMemo, useRef, useState } from "react";

import * as propertiesApi from "@/api/pageProperties";
import { useToast } from "@/hooks/useToast";
import {
  buildBoardAnnouncements,
  buildBoardInstructions,
} from "@/features/database/boardAnnouncements";
import { createBoardKeyboardCoordinates } from "@/features/database/boardKeyboard";
import {
  buildBoardColumns,
  buildCardDetails,
  collectBoardOptions,
  dropIndexWithinColumn,
  findColumnOfPage,
  findDropColumn,
  isBoardColumnId,
  reorderPages,
  resolveBoardKey,
  resolveBoardSort,
  selectColumns,
  upsertProperty,
  withPendingValues,
  type PageBoardColumn,
} from "@/features/database/boardUtils";
import {
  BoardCard,
  BoardCardPreview,
  type MoveChoice,
} from "@/features/database/components/BoardCard";
import { BoardColumn } from "@/features/database/components/BoardColumn";
import { BoardSortControl } from "@/features/database/components/BoardSortControl";
import { CardPropertiesMenu } from "@/features/database/components/CardPropertiesMenu";
import { FIELD_CLASS } from "@/features/database/components/fieldClass";
import { NewChoiceTile } from "@/features/database/components/NewChoiceTile";
import { NoSubpages } from "@/features/database/components/NoSubpages";
import { TableFilters } from "@/features/database/components/TableFilters";
import { usePageTitleOf, usePropertiesForSorting } from "@/features/database/relationHooks";
import { movePageToColumn, type MovePageDeps } from "@/features/database/movePageToColumn";
import {
  filterPages,
  sortPagesByColumn,
  type DerivedColumn,
  type TableFilter,
  type TableSort,
} from "@/features/database/tableUtils";
import type { DatabaseViewPatch } from "@/features/database/viewConfig";
import { useT } from "@/i18n/useT";
import type { Page, PageProperty } from "@/types/entities";

interface DatabaseBoardViewProps {
  pages: Page[];
  properties: PageProperty[];
  columns: DerivedColumn[];
  /** Filters, sort, the grouping property and the card properties belong to the view the block stores. */
  filters: TableFilter[];
  sort: TableSort | null;
  boardGroupKey: string;
  visibleProperties: string[];
  onSettingsChange: (patch: DatabaseViewPatch) => void;
  onPropertiesChange: (next: PageProperty[]) => void;
  /** Creates a sub-page; `undefined` when there is nothing to add it to. */
  onAddPage: () => Promise<Page | undefined>;
  /** Puts a sub-page at an index among the others (page order); resolves to whether it was saved. */
  onReorderPage: (pageId: string, index: number) => Promise<boolean>;
}

// A drop is decided by where the pointer is; a keyboard drag has no pointer, so the card's box decides.
const detectColumn: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  return underPointer.length > 0 ? underPointer : rectIntersection(args);
};

// A sorted board decides the order itself, so the cards in a column must not make room for a drag.
const keepCardsStill: SortingStrategy = () => null;

/**
 * The sub-pages of the database as cards, one column per choice of a select property. Moving a card
 * to another column saves that property's new value; moving it inside its column saves the page's
 * place among its siblings. Either happens at once on screen and goes back if saving fails. Cards
 * can be dragged (pointer or keyboard) or moved from a menu, so no one is left with drag-only. A
 * sort replaces the by-hand order; a new choice can be added from the last tile.
 */
export function DatabaseBoardView({
  pages,
  properties,
  columns,
  filters,
  sort,
  boardGroupKey,
  visibleProperties,
  onSettingsChange,
  onPropertiesChange,
  onAddPage,
  onReorderPage,
}: DatabaseBoardViewProps) {
  const t = useT();
  const { toast } = useToast();
  const [pending, setPending] = useState<Record<string, string | null>>({});
  const [pendingOrder, setPendingOrder] = useState<{ pageId: string; index: number } | null>(
    null,
  );
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const [addingColumnId, setAddingColumnId] = useState<string | null>(null);
  // Said to screen readers when a card is moved from its menu; a drag has dnd-kit's own announcements.
  const [reorderNote, setReorderNote] = useState("");

  const key = resolveBoardKey(boardGroupKey, columns);
  const activeSort = useMemo(() => resolveBoardSort(sort, columns), [sort, columns]);
  const canReorder = activeSort === null;
  const shownProperties = useMemo(
    () => withPendingValues(properties, key, pending),
    [properties, key, pending],
  );
  const orderedPages = useMemo(
    () => (pendingOrder ? reorderPages(pages, pendingOrder.pageId, pendingOrder.index) : pages),
    [pages, pendingOrder],
  );
  const sortableProperties = usePropertiesForSorting(shownProperties);
  const boardColumns = useMemo(() => {
    const visible = filterPages(orderedPages, shownProperties, columns, filters);
    const shown = activeSort
      ? sortPagesByColumn(visible, sortableProperties, activeSort.column, activeSort.direction)
      : visible;
    return buildBoardColumns(shown, shownProperties, key);
  }, [orderedPages, shownProperties, sortableProperties, columns, filters, activeSort, key]);

  // Async saves, key presses and screen reader announcements must see the newest data, not the
  // render they began in.
  const propertiesRef = useRef(properties);
  const boardColumnsRef = useRef(boardColumns);
  const canReorderRef = useRef(canReorder);
  const isReordering = useRef(false);
  useEffect(() => {
    propertiesRef.current = properties;
    boardColumnsRef.current = boardColumns;
    canReorderRef.current = canReorder;
  });

  const coordinateGetter = useMemo(
    () => createBoardKeyboardCoordinates(() => canReorderRef.current),
    [],
  );
  const sensors = useSensors(
    // 8px of movement first, so a click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    // "auto": a board wider than the screen scrolls to the next column at once; the default
    // "smooth" scroll is still moving when a fast Space press drops the card.
    useSensor(KeyboardSensor, { coordinateGetter, scrollBehavior: "auto" }),
  );

  const columnLabel = (column: PageBoardColumn) => column.value ?? t("group.empty");
  const accessibility = useMemo(
    () => ({
      announcements: buildBoardAnnouncements(
        () => boardColumnsRef.current,
        (column) => column.value ?? t("group.empty"),
        t("common.untitled"),
        t,
        () => canReorderRef.current,
      ),
      screenReaderInstructions: buildBoardInstructions(t),
    }),
    [t],
  );

  const titleOf = usePageTitleOf();
  const detailsByPageId = useMemo(
    () => buildCardDetails(shownProperties, visibleProperties, titleOf),
    [shownProperties, visibleProperties, titleOf],
  );

  const moveDeps: MovePageDeps = {
    getProperties: () => propertiesRef.current,
    setProperties: (next) => {
      propertiesRef.current = next;
      onPropertiesChange(next);
    },
    addProperty: propertiesApi.addProperty,
    updatePropertyValue: propertiesApi.updatePropertyValue,
  };

  async function movePage(pageId: string, value: string | null) {
    if (Object.hasOwn(pending, pageId)) return;
    if (findColumnOfPage(boardColumnsRef.current, pageId)?.value === value) return;

    setPending((current) => ({ ...current, [pageId]: value }));
    try {
      await movePageToColumn(pageId, key, value, moveDeps);
    } catch {
      toast(t("boardView.moveFailed"), "error");
    } finally {
      setPending((current) => {
        const next = { ...current };
        delete next[pageId];
        return next;
      });
    }
  }

  /** Places a card at an index among all the rows; one reorder at a time. */
  async function reorderPage(pageId: string, index: number): Promise<boolean> {
    if (isReordering.current) return false;
    isReordering.current = true;
    setPendingOrder({ pageId, index });
    try {
      const saved = await onReorderPage(pageId, index);
      if (!saved) toast(t("boardView.reorderFailed"), "error");
      return saved;
    } catch {
      toast(t("boardView.reorderFailed"), "error");
      return false;
    } finally {
      isReordering.current = false;
      setPendingOrder(null);
    }
  }

  /** The card's menu: one place up or down in its column. */
  async function stepCard(column: PageBoardColumn, pageId: string, step: -1 | 1) {
    const from = column.pages.findIndex((page) => page.id === pageId);
    const neighbour = column.pages[from + step];
    if (from === -1 || !neighbour) return;
    const index = dropIndexWithinColumn(orderedPages, column.pages, pageId, neighbour.id);
    if (index === null) return;

    if (await reorderPage(pageId, index)) {
      setReorderNote(
        t("boardView.reordered", {
          title: column.pages[from].title || t("common.untitled"),
          position: from + step + 1,
          total: column.pages.length,
          column: columnLabel(column),
        }),
      );
    }
  }

  async function addPage(column: PageBoardColumn) {
    setAddingColumnId(column.id);
    try {
      const page = await onAddPage();
      if (page && column.value !== null) await movePage(page.id, column.value);
    } catch {
      toast(t("boardView.addFailed"), "error");
    } finally {
      setAddingColumnId(null);
    }
  }

  /** Adds new choices to the grouping property of every row, so they show as new columns. */
  async function addChoices(choices: string[]): Promise<boolean> {
    try {
      const saved = await propertiesApi.addSelectOptionsToPages(
        pages.map((page) => page.id),
        key,
        choices,
      );
      const next = saved.reduce(upsertProperty, propertiesRef.current);
      propertiesRef.current = next;
      onPropertiesChange(next);
      toast(
        t("boardView.choiceAdded", { property: key, choices: choices.join(", ") }),
        "success",
      );
      return true;
    } catch {
      toast(t("boardView.choiceFailed"), "error");
      return false;
    }
  }

  function handleDragStart({ active }: DragStartEvent) {
    setActivePageId(String(active.id));
  }

  // Cards are drop targets too, so the column under the drag is the one that holds the target.
  function handleDragOver({ over }: DragOverEvent) {
    setOverColumnId(findDropColumn(boardColumnsRef.current, over?.id)?.id ?? null);
  }

  function endDrag() {
    setActivePageId(null);
    setOverColumnId(null);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    endDrag();
    const pageId = String(active.id);
    const source = findColumnOfPage(boardColumns, pageId);
    const target = findDropColumn(boardColumns, over?.id);
    if (!source || !target) return;

    if (target.id !== source.id) {
      void movePage(pageId, target.value);
      return;
    }
    // Dropped on another card of its own column: that is where it goes. A column, or itself, is no change.
    const overId = over ? String(over.id) : "";
    if (!canReorder || isBoardColumnId(overId) || overId === pageId) return;
    const index = dropIndexWithinColumn(orderedPages, source.pages, pageId, overId);
    if (index !== null) void reorderPage(pageId, index);
  }

  if (pages.length === 0) return <NoSubpages onAddPage={() => void onAddPage()} />;

  const choicesFor = selectColumns(columns);
  if (choicesFor.length === 0) {
    return (
      <div className="border-border flex flex-col items-center gap-2 rounded-md border border-dashed px-6 py-8 text-center">
        <p className="text-muted-foreground text-sm">{t("boardView.noSelectTitle")}</p>
        <p className="text-text-faint text-xs">{t("boardView.noSelectHint")}</p>
      </div>
    );
  }

  const moveChoices: MoveChoice[] = boardColumns.map((column) => ({
    id: column.id,
    value: column.value,
    label: columnLabel(column),
  }));
  const cardColumns = columns.filter((column) => column.key !== key);
  const activePage = pages.find((page) => page.id === activePageId);
  const activeColumn = activePageId ? findColumnOfPage(boardColumns, activePageId) : undefined;

  function toggleVisible(name: string, shown: boolean) {
    const next = shown
      ? [...visibleProperties, name]
      : visibleProperties.filter((existing) => existing !== name);
    onSettingsChange({ visibleProperties: next });
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-start gap-3">
        <TableFilters
          columns={columns}
          properties={shownProperties}
          filters={filters}
          onChange={(next) => onSettingsChange({ filters: next })}
        />
        <label className="text-muted-foreground flex items-center gap-2 text-xs">
          {t("group.by")}
          <select
            value={key}
            onChange={(event) => onSettingsChange({ boardGroupKey: event.target.value })}
            className={FIELD_CLASS}
          >
            {choicesFor.map((column) => (
              <option key={column.key} value={column.key}>
                {column.key}
              </option>
            ))}
          </select>
        </label>
        <BoardSortControl
          columns={columns}
          sort={activeSort}
          onChange={(next) => onSettingsChange({ sort: next })}
        />
        {cardColumns.length > 0 && (
          <CardPropertiesMenu
            columns={cardColumns}
            visible={visibleProperties}
            onToggle={toggleVisible}
          />
        )}
      </div>
      {activeSort && (
        <p className="text-text-faint mb-2 text-xs">{t("boardView.sortedHint")}</p>
      )}
      <output className="sr-only">{reorderNote}</output>
      <DndContext
        sensors={sensors}
        collisionDetection={detectColumn}
        accessibility={accessibility}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={endDrag}
      >
        <fieldset
          aria-label={t("boardView.columns")}
          className="m-0 flex min-w-0 items-stretch gap-3 overflow-x-auto border-0 p-0 pb-2"
        >
          {boardColumns.map((column) => (
            <BoardColumn
              key={column.id}
              id={column.id}
              label={columnLabel(column)}
              count={column.pages.length}
              // Only a column the card would move to: its own column is not a target to point at.
              isDropTarget={overColumnId === column.id && activeColumn?.id !== column.id}
              isAdding={addingColumnId === column.id}
              onAddPage={() => void addPage(column)}
            >
              <SortableContext
                items={column.pages.map((page) => page.id)}
                strategy={canReorder ? verticalListSortingStrategy : keepCardsStill}
              >
                {column.pages.map((page, index) => (
                  <BoardCard
                    key={page.id}
                    page={page}
                    details={detailsByPageId(page.id)}
                    choices={moveChoices}
                    currentColumnId={column.id}
                    isMoving={Object.hasOwn(pending, page.id)}
                    onMove={(value) => void movePage(page.id, value)}
                    reorder={
                      canReorder
                        ? {
                            canMoveUp: index > 0,
                            canMoveDown: index < column.pages.length - 1,
                            isSaving: pendingOrder !== null,
                            onStep: (step) => void stepCard(column, page.id, step),
                          }
                        : null
                    }
                  />
                ))}
              </SortableContext>
            </BoardColumn>
          ))}
          <NewChoiceTile
            existing={collectBoardOptions(shownProperties, key)}
            onAdd={addChoices}
          />
        </fieldset>
        <DragOverlay>
          {activePage && (
            <BoardCardPreview page={activePage} details={detailsByPageId(activePage.id)} />
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
