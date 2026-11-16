import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { memo, useMemo } from "react";

import { BlockRow } from "@/features/editor/components/BlockRow";
import { ListItemView } from "@/features/editor/components/ListItemView";
import { useBlockEditingHandlers } from "@/features/editor/useBlockEditingHandlers";
import { getOrderedBlocks, groupIntoRuns } from "@/lib/blocks";
import { applyTaskMeta } from "@/lib/tasks";
import { useEditorStore } from "@/stores/useEditorStore";
import type { Block } from "@/types/entities";

interface ListRunItemProps {
  block: Block;
  pageId: string;
  previousBlockId: string | null;
  nextBlockId: string | null;
  numberInList?: number;
}

/** One <li> — a real component so useBlockEditingHandlers is called at the top level, not inside a .map(). */
const ListRunItem = memo(function ListRunItem({
  block,
  pageId,
  previousBlockId,
  nextBlockId,
  numberInList,
}: ListRunItemProps) {
  const updateBlockContent = useEditorStore((s) => s.updateBlockContent);
  const { handlers } = useBlockEditingHandlers(block, pageId, previousBlockId, nextBlockId);
  const sortable = useSortable({ id: block.id, data: { type: "block" } });

  return (
    <ListItemView
      key={`${block.id}-${block.type}`}
      block={block as Block & { content: { html?: string; checked?: boolean } }}
      numberInList={numberInList}
      sortable={sortable}
      onChangeTaskMeta={(patch) =>
        updateBlockContent(block.id, applyTaskMeta(block.content, patch))
      }
      onToggleChecked={() =>
        updateBlockContent(block.id, { ...block.content, checked: !block.content.checked })
      }
      onChange={(html) => updateBlockContent(block.id, { ...block.content, html })}
      {...handlers}
    />
  );
});

const ID_SEPARATOR = "\u0000";

interface BlockListProps {
  pageId: string;
  parentBlockId?: string | null;
}

export function BlockList({ pageId, parentBlockId = null }: BlockListProps) {
  const blocksById = useEditorStore((s) => s.blocksById);

  // getOrderedBlocks/groupIntoRuns re-scan the whole map on every keystroke
  // (blocksById changes on every edit) — memoizing means a re-render caused
  // by something other than this page's blocks changing doesn't redo the work.
  // The id list and index lookup are built once here: looking each block up with findIndex
  // inside the render loop made a long page cost n² work on every keystroke.
  const { runs, idsKey, indexById } = useMemo(() => {
    const orderedBlocks = getOrderedBlocks(blocksById, pageId, parentBlockId);
    return {
      runs: groupIntoRuns(orderedBlocks),
      idsKey: orderedBlocks.map((b) => b.id).join(ID_SEPARATOR),
      indexById: new Map(orderedBlocks.map((b, i) => [b.id, i])),
    };
  }, [blocksById, pageId, parentBlockId]);

  // Same list, same array: dnd-kit re-renders every block when it receives a new `items` array,
  // and typing in one block creates a new one on every keystroke.
  const ids = useMemo(() => (idsKey ? idsKey.split(ID_SEPARATOR) : []), [idsKey]);

  return (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      <div className="flex flex-col gap-0.5">
        {runs.map((run) => {
          if (run.kind === "single") {
            const index = indexById.get(run.block.id) ?? -1;
            return (
              <BlockRow
                key={run.block.id}
                block={run.block}
                pageId={pageId}
                previousBlockId={ids[index - 1] ?? null}
                nextBlockId={ids[index + 1] ?? null}
              />
            );
          }

          const ListTag = run.type === "numberedList" ? "ol" : "ul";
          const runKey = run.blocks[0].id;
          return (
            <ListTag key={runKey} className="flex flex-col gap-0.5 ps-0.5">
              {run.blocks.map((block, itemIndex) => {
                const index = indexById.get(block.id) ?? -1;
                return (
                  <ListRunItem
                    key={block.id}
                    block={block}
                    pageId={pageId}
                    previousBlockId={ids[index - 1] ?? null}
                    nextBlockId={ids[index + 1] ?? null}
                    numberInList={itemIndex + 1}
                  />
                );
              })}
            </ListTag>
          );
        })}
      </div>
    </SortableContext>
  );
}
