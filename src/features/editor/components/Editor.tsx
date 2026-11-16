import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useEffect, useMemo, useRef } from "react";

import { BlockList } from "@/features/editor/components/BlockList";
import { BlockSelectionBar } from "@/features/editor/components/BlockSelectionBar";
import { FindBar } from "@/features/editor/components/FindBar";
import { PageOutline } from "@/features/editor/components/PageOutline";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { EditorSkeleton } from "@/features/editor/components/EditorSkeleton";
import { useEditorFocus } from "@/features/editor/useEditorFocus";
import { useFindInPage } from "@/features/editor/useFindInPage";
import {
  buildDragAnnouncements,
  buildDragInstructions,
} from "@/features/editor/dragAnnouncements";
import { useBlockSelectionShortcuts } from "@/features/editor/useBlockSelectionShortcuts";
import { useHistoryShortcuts } from "@/features/editor/useHistoryShortcuts";
import { MissingBlockLinksContext } from "@/features/editor/useMissingBlockLinks";
import { useMissingBlockTargets } from "@/features/editor/useMissingBlockTargets";
import { useScrollToBlock } from "@/features/editor/useScrollToBlock";
import { usePageLayout } from "@/hooks/usePageLayout";
import { useToast } from "@/hooks/useToast";
import { useT } from "@/i18n/useT";
import { getOrderedBlocks } from "@/lib/blocks";
import { useBlockSelectionStore } from "@/stores/useBlockSelectionStore";
import { editorHistory, useEditorStore } from "@/stores/useEditorStore";

// Module-level so the sensors keep their identity: new option objects on every render make
// dnd-kit rebuild its context and re-render every block on the page.
const POINTER_SENSOR_OPTIONS = { activationConstraint: { distance: 8 } };
const KEYBOARD_SENSOR_OPTIONS = { coordinateGetter: sortableKeyboardCoordinates };

function EditorBody({ pageId }: { pageId: string }) {
  const isLoading = useEditorStore((s) => s.isLoading);
  const loadedPageId = useEditorStore((s) => s.loadedPageId);
  // A count, not the block map: typing changes the map on every keystroke, and nothing here
  // needs to redraw unless a block is added or removed. Handlers read the map when they run.
  const topLevelCount = useEditorStore(
    (s) => getOrderedBlocks(s.blocksById, pageId, null).length,
  );
  const createBlock = useEditorStore((s) => s.createBlock);
  const reorderBlock = useEditorStore((s) => s.reorderBlock);
  const { widthClass, fontClass, sizeClass } = usePageLayout(pageId);
  const { focus } = useEditorFocus();
  useHistoryShortcuts();
  useBlockSelectionShortcuts(pageId);
  useFindInPage(pageId);
  const t = useT();
  const { toast } = useToast();
  useScrollToBlock(pageId, { onMissing: () => toast(t("wikilink.targetMissing")) });
  const missingBlockIds = useMissingBlockTargets(pageId);
  // Read blocks at announce time, so the position reflects the move in progress.
  const dragAccessibility = useMemo(
    () => ({
      announcements: buildDragAnnouncements(() => useEditorStore.getState().blocksById, t),
      screenReaderInstructions: buildDragInstructions(t),
    }),
    [t],
  );

  // A selection belongs to one page: drop it when leaving.
  useEffect(() => () => useBlockSelectionStore.getState().clear(), [pageId]);

  const seededPageIdRef = useRef<string | null>(null);

  // Pointer: 8px of movement before a drag starts, so clicking into a block
  // to edit text doesn't get mistaken for the start of a drag gesture.
  // Keyboard: Tab to a grip handle, Space/Enter to pick up, arrow keys to
  // move, Space/Enter to drop, Escape to cancel — dnd-kit's standard
  // pattern, not something this app builds itself.
  const sensors = useSensors(
    useSensor(PointerSensor, POINTER_SENSOR_OPTIONS),
    useSensor(KeyboardSensor, KEYBOARD_SENSOR_OPTIONS),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    // Reordering is scoped to siblings — a block only ever reorders among
    // the other blocks sharing its own parentBlockId (top-level blocks
    // among themselves, a toggle's children among themselves). Both ids
    // come from the store directly since drag-and-drop never crosses scopes.
    const { blocksById } = useEditorStore.getState();
    const draggedBlock = blocksById[String(active.id)];
    if (!draggedBlock) return;
    const siblings = getOrderedBlocks(blocksById, pageId, draggedBlock.parentBlockId);
    const newIndex = siblings.findIndex((b) => b.id === over.id);
    if (newIndex === -1) return;

    void reorderBlock(draggedBlock.id, newIndex);
  }

  // A brand-new page has nothing to click into — seed one empty paragraph
  // so there's always somewhere to start typing. Guarded on loadedPageId,
  // not just isLoading: on first mount isLoading briefly reads "false" from
  // the store's initial state, before this page's load has even started —
  // without the loadedPageId check that looks identical to "confirmed
  // empty" and seeds a spurious block into a page that already has content.
  useEffect(() => {
    if (
      isLoading ||
      loadedPageId !== pageId ||
      topLevelCount > 0 ||
      seededPageIdRef.current === pageId
    ) {
      return;
    }
    seededPageIdRef.current = pageId;
    createBlock({ pageId, type: "paragraph", content: { html: "" }, parentBlockId: null }).then(
      (created) => {
        // The starter block isn't a user edit: undoing it would leave nowhere to type.
        editorHistory.clear();
        requestAnimationFrame(() => focus(created.id));
      },
    );
    // createBlock/focus are stable (Zustand action / context value) — only
    // isLoading, loadedPageId, the block count, and the page itself should
    // retrigger this.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, loadedPageId, topLevelCount, pageId]);

  if (isLoading) return <EditorSkeleton />;

  return (
    <div className={`mx-auto px-6 py-6 ${widthClass} ${fontClass} ${sizeClass}`}>
      <FindBar />
      <PageOutline pageId={pageId} />
      <BlockSelectionBar />
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={dragAccessibility}
      >
        <MissingBlockLinksContext.Provider value={missingBlockIds}>
          <BlockList pageId={pageId} />
        </MissingBlockLinksContext.Provider>
      </DndContext>
      <button
        type="button"
        onClick={() =>
          focus(getOrderedBlocks(useEditorStore.getState().blocksById, pageId, null).at(-1)?.id)
        }
        aria-label={t("editor.continueWriting")}
        className="h-16 w-full cursor-text print:hidden"
      />
    </div>
  );
}

export function Editor({ pageId }: { pageId: string }) {
  const loadBlocks = useEditorStore((s) => s.loadBlocks);
  const clear = useEditorStore((s) => s.clear);

  useEffect(() => {
    loadBlocks(pageId);
    return () => clear();
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  return (
    <EditorFocusProvider>
      <EditorBody pageId={pageId} />
    </EditorFocusProvider>
  );
}
