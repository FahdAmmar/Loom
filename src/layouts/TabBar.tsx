import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FileText, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import { useTabActions } from "@/hooks/useTabActions";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import {
  moveTargetIndex,
  nextFocusIndex,
  parseTabPath,
  type Tab,
  type TabScreen,
} from "@/lib/tabs";
import { cn } from "@/lib/utils";
import { usePageStore } from "@/stores/usePageStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useTabsStore } from "@/stores/useTabsStore";
import type { Page } from "@/types/entities";

const SCREEN_LABEL_KEYS: Record<TabScreen, MessageKey> = {
  home: "home.title",
  graph: "nav.graph",
  tasks: "nav.tasks",
  tags: "nav.tags",
  templates: "nav.templates",
  trash: "nav.trash",
  settings: "nav.settings",
};

type Translate = ReturnType<typeof useT>;

interface TabInfo {
  label: string;
  icon: string | undefined;
}

/** A tab's title follows its page (so a rename shows at once); a screen uses its own name. */
function describeTab(tab: Tab, pagesById: Record<string, Page>, t: Translate): TabInfo {
  const route = parseTabPath(tab.path);
  if (route?.kind === "page") {
    const page = pagesById[route.pageId];
    return { label: page?.title || t("common.untitled"), icon: page?.icon };
  }
  return { label: t(SCREEN_LABEL_KEYS[route?.screen ?? "home"]), icon: undefined };
}

interface SortableTabProps {
  tab: Tab;
  info: TabInfo;
  isSelected: boolean;
  isTabStop: boolean;
  onActivate: () => void;
  onClose: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * One tab. Its name comes from the title alone (`aria-labelledby`); the keyboard closes it with
 * Delete and shows it with Enter or Space.
 */
function SortableTab({
  tab,
  info,
  isSelected,
  isTabStop,
  onActivate,
  onClose,
  onKeyDown,
}: SortableTabProps) {
  const t = useT();
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: tab.id,
  });
  // Tabs only slide sideways, whatever the pointer does.
  const style = {
    transform: CSS.Transform.toString(transform ? { ...transform, y: 0 } : null),
    transition,
  };

  function handleAuxClick(event: MouseEvent) {
    if (event.button !== 1) return;
    event.preventDefault();
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    // Enter and Space show the tab; a native button would do this by itself, a div does not.
    if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      onActivate();
      return;
    }
    onKeyDown(event);
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      role="tab"
      id={`tab-${tab.id}`}
      aria-selected={isSelected}
      aria-labelledby={`tab-title-${tab.id}`}
      aria-keyshortcuts="Delete"
      tabIndex={isTabStop ? 0 : -1}
      title={info.label}
      {...listeners}
      onClick={onActivate}
      onAuxClick={handleAuxClick}
      onMouseDown={(event) => {
        // Without this, Windows turns a middle press into autoscrolling.
        if (event.button === 1) event.preventDefault();
      }}
      onKeyDown={handleKeyDown}
      className={cn(
        "group focus-visible:ring-ring relative flex max-w-56 min-w-28 shrink-0 cursor-pointer items-center gap-1.5 rounded-md py-1.5 ps-2.5 pe-1 text-sm focus-visible:ring-2 focus-visible:outline-none",
        isSelected
          ? "bg-background text-foreground font-medium shadow-sm"
          : "text-muted-foreground hover:bg-accent",
        isDragging && "z-10 opacity-70",
      )}
    >
      {info.icon ? (
        <span aria-hidden="true" className="shrink-0 text-sm leading-none">
          {info.icon}
        </span>
      ) : (
        <FileText aria-hidden="true" className="size-3.5 shrink-0" />
      )}
      <span id={`tab-title-${tab.id}`} dir="auto" className="min-w-0 flex-1 truncate">
        {info.label}
      </span>
      {/* A pointer shortcut only (hidden from assistive technology): a tab list may own nothing but
          tabs, and a control nested in a tab is an axe violation. Everyone else closes a tab
          with Delete or the "Close tab" palette command. */}
      <span
        aria-hidden="true"
        title={t("tabs.close", { title: info.label })}
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        className="text-text-faint hover:bg-secondary hover:text-foreground flex size-5 shrink-0 items-center justify-center rounded"
      >
        <X className="size-3" />
      </span>
    </div>
  );
}

// Module-level so the sensors keep their identity: new option objects on every render make
// dnd-kit rebuild its context and re-render every sortable item.
const POINTER_SENSOR_OPTIONS = { activationConstraint: { distance: 6 } };

/**
 * The open tabs, under the top bar. It appears once a second tab is open. Tabs only hold routes:
 * showing one is a navigation, so the URL stays the source of truth. The arrow keys move focus
 * (Enter or Space shows the tab), Delete closes it and Alt+Shift+arrow moves it; dragging moves it
 * with a pointer.
 */
export function TabBar() {
  const t = useT();
  const isRtl = useSettingsStore((s) => s.direction) === "rtl";
  const tabs = useTabsStore((s) => s.tabs);
  const activeTabId = useTabsStore((s) => s.activeTabId);
  const reorderTab = useTabsStore((s) => s.reorderTab);
  const pagesById = usePageStore((s) => s.pagesById);
  const { activate, close } = useTabActions();
  const listRef = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState("");
  // A few pixels of movement before a drag starts, so a plain click still shows the tab.
  const sensors = useSensors(useSensor(PointerSensor, POINTER_SENSOR_OPTIONS));

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeTabId, tabs.length]);

  if (tabs.length < 2) return null;

  const infoById = new Map(tabs.map((tab) => [tab.id, describeTab(tab, pagesById, t)]));
  const labelOf = (id: string | number) => infoById.get(String(id))?.label ?? "";
  const tabStopId = tabs.some((tab) => tab.id === activeTabId) ? activeTabId : tabs[0]?.id;

  function focusTabAt(index: number) {
    const elements = listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]');
    const target = elements?.[index];
    if (target) target.focus();
    else document.getElementById("main-content")?.focus();
  }

  function moveTo(from: number, to: number, title: string) {
    reorderTab(from, to);
    setAnnouncement(t("tabs.moved", { title, position: to + 1, total: tabs.length }));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    const tab = tabs[index];
    if (!tab) return;

    if (event.key === "Delete") {
      event.preventDefault();
      close(tab.id);
      // The closed tab's place is taken by the next one, or by the one before it at the end.
      requestAnimationFrame(() => focusTabAt(Math.min(index, tabs.length - 2)));
      return;
    }

    if (event.altKey && event.shiftKey) {
      const target = moveTargetIndex(index, tabs.length, event.key, isRtl);
      if (target === null) return;
      event.preventDefault();
      moveTo(index, target, labelOf(tab.id));
      return;
    }

    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = nextFocusIndex(index, tabs.length, event.key, isRtl);
    if (next === null) return;
    event.preventDefault();
    focusTabAt(next);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = tabs.findIndex((tab) => tab.id === active.id);
    const to = tabs.findIndex((tab) => tab.id === over.id);
    if (from !== -1 && to !== -1) moveTo(from, to, labelOf(active.id));
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => t("tabs.pickedUp", { title: labelOf(active.id) }),
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: ({ active }) => t("tabs.dragCancelled", { title: labelOf(active.id) }),
  };

  return (
    <nav
      aria-label={t("tabs.bar")}
      className="border-border bg-muted/40 flex items-center border-b px-2 print:hidden"
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={{ announcements }}
      >
        <SortableContext
          items={tabs.map((tab) => tab.id)}
          strategy={horizontalListSortingStrategy}
        >
          {/* The padding keeps the focus ring of the first and last tab from being clipped. */}
          <div
            ref={listRef}
            role="tablist"
            aria-label={t("tabs.list")}
            aria-describedby="tabs-hint"
            className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto p-1"
          >
            {tabs.map((tab, index) => (
              <SortableTab
                key={tab.id}
                tab={tab}
                info={infoById.get(tab.id) ?? { label: "", icon: undefined }}
                isSelected={tab.id === activeTabId}
                isTabStop={tab.id === tabStopId}
                onActivate={() => activate(tab.id)}
                onClose={() => close(tab.id)}
                onKeyDown={(event) => handleKeyDown(event, index)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <span id="tabs-hint" className="sr-only">
        {t("tabs.closeHint")}
      </span>
      <output aria-live="polite" className="sr-only">
        {announcement}
      </output>
    </nav>
  );
}
