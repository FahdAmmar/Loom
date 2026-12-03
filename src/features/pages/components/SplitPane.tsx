import { ArrowLeftRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import * as blocksApi from "@/api/blocks";
import { markdownToSafeHtml } from "@/features/markdown/exportHtml";
import { pageToMarkdown } from "@/features/markdown/exportMarkdown";
import { useT } from "@/i18n/useT";
import { useSplitViewStore } from "@/stores/useSplitViewStore";
import type { Page } from "@/types/entities";
import { WORKSPACE_ID } from "@/lib/workspace";

type PaneContent =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; html: string; isEmpty: boolean };

interface SplitPaneProps {
  /** The page shown here. Give the pane `key={page.id}` so another page starts from "loading". */
  page: Page;
  /** The page in the main column; "Open here" swaps the two. */
  mainPageId: string;
}

/**
 * A second page beside the main one, to read while writing. Read-only on purpose: the editor
 * state (`useEditorStore`, history, selection) holds one page at a time, so a second live editor
 * would be a refactor of its own. This renders the page's Markdown export as sanitized HTML.
 */
export function SplitPane({ page, mainPageId }: SplitPaneProps) {
  const t = useT();
  const navigate = useNavigate();
  const closeSplit = useSplitViewStore((s) => s.close);
  const openSplit = useSplitViewStore((s) => s.open);
  const [content, setContent] = useState<PaneContent>({ status: "loading" });
  const title = page.title || t("common.untitled");

  useEffect(() => {
    let isCurrent = true;
    blocksApi
      .listBlocks(page.id)
      .then((blocks) => {
        if (!isCurrent) return;
        const markdown = pageToMarkdown(title, page.id, blocks);
        setContent({
          status: "ready",
          html: markdownToSafeHtml(markdown),
          isEmpty: blocks.length === 0,
        });
      })
      .catch(() => {
        if (isCurrent) setContent({ status: "error" });
      });
    return () => {
      isCurrent = false;
    };
  }, [page.id, title]);

  function handleOpenHere() {
    openSplit(mainPageId);
    navigate(`/w/${WORKSPACE_ID}/p/${page.id}`, { viewTransition: true });
  }

  return (
    <aside
      aria-label={t("split.label", { title })}
      className="border-border bg-background flex h-full w-[42%] max-w-2xl min-w-80 shrink-0 flex-col border-s print:hidden"
    >
      <div className="border-border flex items-center gap-1 border-b px-3 py-2">
        <span className="bg-secondary text-muted-foreground rounded px-1.5 py-0.5 text-xs font-medium">
          {t("split.readOnly")}
        </span>
        <span className="min-w-0 flex-1" />
        <button
          type="button"
          onClick={handleOpenHere}
          title={t("split.openHereHint")}
          className="text-muted-foreground hover:bg-accent hover:text-foreground flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium"
        >
          <ArrowLeftRight aria-hidden="true" className="size-3.5" />
          {t("split.openHere")}
        </button>
        <button
          type="button"
          onClick={closeSplit}
          aria-label={t("split.close")}
          title={t("split.close")}
          className="text-muted-foreground hover:bg-accent hover:text-foreground flex size-7 items-center justify-center rounded-md"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {content.status === "loading" && (
          <output aria-label={title} className="flex flex-col gap-2">
            <span className="bg-muted block h-6 w-2/3 animate-pulse rounded" />
            <span className="bg-muted block h-4 w-full animate-pulse rounded" />
            <span className="bg-muted block h-4 w-5/6 animate-pulse rounded" />
          </output>
        )}
        {content.status === "error" && (
          <p role="alert" className="text-destructive text-sm">
            {t("split.loadFailed")}
          </p>
        )}
        {content.status === "ready" && (
          // The markup comes from `markdownToSafeHtml`, which sanitizes it.
          <article
            className="split-article"
            dangerouslySetInnerHTML={{ __html: content.html }}
          />
        )}
        {content.status === "ready" && content.isEmpty && (
          <p className="text-muted-foreground mt-3 text-sm">{t("split.empty")}</p>
        )}
      </div>
    </aside>
  );
}
