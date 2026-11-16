import { lazy, Suspense, useEffect } from "react";
import { FileQuestion } from "lucide-react";
import { Link, useParams } from "react-router";

import { EmptyState } from "@/components/EmptyState";
import { EditorSkeleton } from "@/features/editor/components/EditorSkeleton";
import { LocalGraph } from "@/features/graph/components/LocalGraph";
import { BacklinksPanel } from "@/features/pages/components/BacklinksPanel";
import { PageHeader } from "@/features/pages/components/PageHeader";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { isSplitPageGone, resolveSplitPage, SPLIT_MEDIA_QUERY } from "@/lib/splitView";
import { usePageStore } from "@/stores/usePageStore";
import { useSplitViewStore } from "@/stores/useSplitViewStore";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useT } from "@/i18n/useT";

const Editor = lazy(() =>
  import("@/features/editor/components/Editor").then((m) => ({ default: m.Editor })),
);
// Only people who open a second pane need the Markdown renderer behind it.
const SplitPane = lazy(() =>
  import("@/features/pages/components/SplitPane").then((m) => ({ default: m.SplitPane })),
);

export function PageRoute() {
  const t = useT();
  const { pageId, workspaceId } = useParams();
  const page = usePageStore((s) => (pageId ? s.pagesById[pageId] : undefined));
  const isLoading = usePageStore((s) => s.isLoading);
  const setCurrentPage = usePageStore((s) => s.setCurrentPage);
  const recordVisit = usePageStore((s) => s.recordVisit);
  const pagesById = usePageStore((s) => s.pagesById);
  const hasLoaded = usePageStore((s) => s.hasLoaded);
  const splitPageId = useSplitViewStore((s) => s.pageId);
  const closeSplit = useSplitViewStore((s) => s.close);
  const isWide = useMediaQuery(SPLIT_MEDIA_QUERY);

  // null while pages load, so a reload does not flash "Page not found" in the tab title.
  useDocumentTitle(
    page ? page.title || t("common.untitled") : isLoading ? null : t("pageMissing.title"),
  );

  useEffect(() => {
    setCurrentPage(pageId ?? null);
    return () => setCurrentPage(null);
  }, [pageId, setCurrentPage]);

  useEffect(() => {
    if (page) recordVisit(page.id);
    // Only the page's existence should trigger this, not every store update.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.id]);

  // A second page that was deleted (or restored from an old backup) must not linger in storage.
  useEffect(() => {
    if (isSplitPageGone(splitPageId, pagesById, hasLoaded)) closeSplit();
  }, [splitPageId, pagesById, hasLoaded, closeSplit]);

  if (!page) {
    if (isLoading) return null; // avoid a "not found" flash while pages are still loading
    return (
      <EmptyState
        as="h1"
        icon={<FileQuestion className="size-5" />}
        title={t("pageMissing.title")}
        description={t("pageMissing.description")}
        action={
          <Link
            to={`/w/${workspaceId}`}
            viewTransition
            className="text-primary mt-2 text-sm font-medium hover:underline"
          >
            {t("common.backToWorkspace")}
          </Link>
        }
      />
    );
  }

  // Narrow screens keep the stored choice but show one column (see SPLIT_MIN_WIDTH_PX).
  const splitPage = isWide
    ? resolveSplitPage({ mainPageId: page.id, splitPageId, pagesById })
    : null;

  // The same two wrappers with or without a second pane, so opening or closing it does not
  // remount the editor.
  return (
    <div className={splitPage ? "flex h-full min-h-0" : undefined}>
      <div className={splitPage ? "min-w-0 flex-1 overflow-y-auto" : undefined}>
        <PageHeader key={page.id} page={page} />
        <Suspense fallback={<EditorSkeleton />}>
          <Editor key={page.id} pageId={page.id} />
        </Suspense>
        <BacklinksPanel key={`backlinks-${page.id}`} pageId={page.id} />
        <LocalGraph key={`local-graph-${page.id}`} pageId={page.id} />
      </div>
      {splitPage && (
        <Suspense fallback={null}>
          <SplitPane key={splitPage.id} page={splitPage} mainPageId={page.id} />
        </Suspense>
      )}
    </div>
  );
}
