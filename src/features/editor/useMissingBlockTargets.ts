import { useEffect, useState } from "react";

import { listBlocks } from "@/api/blocks";
import { collectBlockLinkTargets, findMissingBlockIds } from "@/lib/blockLink";
import { useEditorStore } from "@/stores/useEditorStore";

const NONE: ReadonlySet<string> = new Set();

/** Typing changes the store on every key; the links only need checking once it pauses. */
const RECHECK_DELAY_MS = 400;

function isSameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}

/** The ids of a page's blocks, or `null` when they cannot be read (then its links are not judged). */
async function readBlockIds(pageId: string): Promise<ReadonlySet<string> | null> {
  try {
    return new Set((await listBlocks(pageId)).map((block) => block.id));
  } catch {
    return null;
  }
}

/**
 * Which blocks the chips of this page point at that no longer exist. The open page is read from
 * the editor store, so deleting a block (or undoing it) is noticed after a short pause; the
 * other pages are read through the API once per visit. Derived on the spot and never stored.
 */
export function useMissingBlockTargets(pageId: string): ReadonlySet<string> {
  const [missing, setMissing] = useState<ReadonlySet<string>>(NONE);

  useEffect(() => {
    let isCurrent = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latestRun = 0;
    const otherPages = new Map<string, Promise<ReadonlySet<string> | null>>();

    async function check() {
      const { blocksById, loadedPageId, isLoading } = useEditorStore.getState();
      if (loadedPageId !== pageId || isLoading) return;
      const run = ++latestRun;

      const targets = collectBlockLinkTargets(Object.values(blocksById));
      const existing = new Map<string, ReadonlySet<string>>([
        [pageId, new Set(Object.keys(blocksById))],
      ]);
      await Promise.all(
        [...targets.keys()]
          .filter((targetPageId) => targetPageId !== pageId)
          .map(async (targetPageId) => {
            if (!otherPages.has(targetPageId))
              otherPages.set(targetPageId, readBlockIds(targetPageId));
            const ids = await otherPages.get(targetPageId);
            if (ids) existing.set(targetPageId, ids);
          }),
      );

      // A slower, older check must not overwrite a newer answer.
      if (!isCurrent || run !== latestRun) return;
      const next = findMissingBlockIds(targets, existing);
      setMissing((previous) => (isSameSet(previous, next) ? previous : next));
    }

    void check();
    const unsubscribe = useEditorStore.subscribe((state, before) => {
      if (
        state.blocksById === before.blocksById &&
        state.loadedPageId === before.loadedPageId
      ) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => void check(), RECHECK_DELAY_MS);
    });
    return () => {
      isCurrent = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [pageId]);

  return missing;
}
