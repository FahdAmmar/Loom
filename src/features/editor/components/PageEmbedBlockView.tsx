import { ArrowUpRight, ChevronRight, FileText, FileXCorner } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { EmbeddedBlockList } from "@/features/editor/components/EmbeddedBlockList";
import { PageEmbedPicker } from "@/features/editor/components/PageEmbedPicker";
import { pageLinkPath } from "@/features/editor/nodes/pageLinkNode";
import { useNearViewport } from "@/features/editor/useNearViewport";
import { usePageBlockMap } from "@/features/editor/usePageBlockMap";
import { useT } from "@/i18n/useT";
import { extractPlainText } from "@/lib/blocks";
import { collectBlockLinkTargets, findMissingBlockIds } from "@/lib/blockLink";
import {
  getEmbedBlocker,
  getEmbeddedBlocks,
  MAX_EMBEDDED_BLOCKS,
  readPageEmbedContent,
  type PageEmbedContent,
} from "@/lib/embeds";
import { opensInNewTab } from "@/lib/tabs";
import { usePageStore } from "@/stores/usePageStore";
import { useTabsStore } from "@/stores/useTabsStore";
import type { Block } from "@/types/entities";

/** About 24rem; a longer source is clipped with "Show more". */
const CLIP_CLASS = "max-h-96";
const NO_MISSING: ReadonlySet<string> = new Set();
const NO_BLOCKS: Block[] = [];

interface ModifierEvent {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
}

interface PageEmbedBlockViewProps {
  content: Block["content"];
  /**
   * The pages whose content is on the way down to this embed, outermost first: the page being
   * edited, then each page embedded above this one. It is what stops a page from drawing itself.
   */
  ancestors: readonly string[];
  /** Only the embed block of the page being edited can choose its page. */
  onChange?: (content: PageEmbedContent) => void;
  onBackspaceEmpty?: () => void;
}

function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="border-border text-muted-foreground flex items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-sm">
      <span className="shrink-0" aria-hidden="true">
        {icon}
      </span>
      <span dir="auto" className="min-w-0">
        {children}
      </span>
    </div>
  );
}

function Skeleton({ label }: { label: string }) {
  return (
    <output className="border-border bg-card/40 flex flex-col gap-2 rounded-lg border px-3 py-3">
      <span className="sr-only">{label}</span>
      <span
        aria-hidden="true"
        className="bg-muted h-4 w-1/3 animate-pulse rounded motion-reduce:animate-none"
      />
      <span
        aria-hidden="true"
        className="bg-muted h-3 w-full animate-pulse rounded motion-reduce:animate-none"
      />
      <span
        aria-hidden="true"
        className="bg-muted h-3 w-4/5 animate-pulse rounded motion-reduce:animate-none"
      />
    </output>
  );
}

export function PageEmbedBlockView({
  content,
  ancestors,
  onChange,
  onBackspaceEmpty,
}: PageEmbedBlockViewProps) {
  const t = useT();
  const target = readPageEmbedContent(content);

  if (target) return <PageEmbedCard target={target} ancestors={ancestors} />;
  if (onChange) {
    return (
      <PageEmbedPicker
        hostPageId={ancestors[0]}
        onPick={onChange}
        onBackspaceEmpty={onBackspaceEmpty}
      />
    );
  }
  return (
    <Notice icon={<FileXCorner className="size-4" />}>{t("pageEmbed.unavailable")}</Notice>
  );
}

interface PageEmbedCardProps {
  target: PageEmbedContent;
  ancestors: readonly string[];
}

/**
 * Reads nothing until the embed is on or near the screen, so a page full of embeds, or an embed of
 * a page full of embeds, costs only what is in view. Once loaded it stays loaded.
 */
function PageEmbedCard({ target, ancestors }: PageEmbedCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hasBeenNear, setHasBeenNear] = useState(false);
  const isNear = useNearViewport(ref, !hasBeenNear);

  useEffect(() => {
    if (isNear) setHasBeenNear(true);
  }, [isNear]);

  return (
    <div ref={ref}>
      <PageEmbedBody target={target} ancestors={ancestors} shouldLoad={hasBeenNear} />
    </div>
  );
}

interface PageEmbedBodyProps extends PageEmbedCardProps {
  shouldLoad: boolean;
}

function PageEmbedBody({ target, ancestors, shouldLoad }: PageEmbedBodyProps) {
  const t = useT();
  const navigate = useNavigate();
  // The store holds live pages only, so a trashed or deleted source simply is not there. `hasOwn`
  // because a stored id such as "constructor" would otherwise find a property of the object.
  const page = usePageStore((s) =>
    Object.hasOwn(s.pagesById, target.pageId) ? s.pagesById[target.pageId] : undefined,
  );
  const arePagesLoading = usePageStore((s) => s.isLoading);
  const blocker = getEmbedBlocker(ancestors, target.pageId);
  const { blocksById } = usePageBlockMap(page && !blocker && shouldLoad ? target.pageId : null);

  const blocks = useMemo(
    () =>
      blocksById ? getEmbeddedBlocks(blocksById, target.pageId, target.headingBlockId) : null,
    [blocksById, target.pageId, target.headingBlockId],
  );
  const isTruncated = blocks !== null && blocks.length > MAX_EMBEDDED_BLOCKS;
  // Cut before anything walks the blocks, so a huge source costs no more than its first 200.
  const shownBlocks = useMemo(
    () => (isTruncated ? blocks.slice(0, MAX_EMBEDDED_BLOCKS) : (blocks ?? NO_BLOCKS)),
    [blocks, isTruncated],
  );
  const missingBlockIds = useMemo(() => {
    if (!blocksById) return NO_MISSING;
    const existing = new Map([[target.pageId, new Set(Object.keys(blocksById))]]);
    return findMissingBlockIds(collectBlockLinkTargets(shownBlocks), existing);
  }, [shownBlocks, blocksById, target.pageId]);

  const bodyRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [isExpanded, setExpanded] = useState(false);
  const [isClipped, setClipped] = useState(false);

  // Watches the content, not the clipped box: the box keeps its height while the text grows.
  useEffect(() => {
    const body = bodyRef.current;
    const inner = contentRef.current;
    if (!body || !inner) return;
    const measure = () => setClipped(inner.offsetHeight > body.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [blocks, isExpanded]);

  if (!page) {
    return arePagesLoading ? (
      <Skeleton label={t("pageEmbed.loading")} />
    ) : (
      <Notice icon={<FileXCorner className="size-4" />}>{t("pageEmbed.unavailable")}</Notice>
    );
  }

  const title = page.title || t("common.untitled");
  const path = pageLinkPath(target.pageId, target.headingBlockId);

  function open(event: ModifierEvent) {
    if (opensInNewTab(event)) useTabsStore.getState().openTab(path);
    else navigate(path, { viewTransition: true });
  }

  if (blocker === "cycle") {
    return (
      <Notice icon={<FileXCorner className="size-4" />}>{t("pageEmbed.selfEmbed")}</Notice>
    );
  }
  if (blocker === "tooDeep") {
    return (
      <Notice icon={<FileText className="size-4" />}>
        {t("pageEmbed.tooDeep", { page: title })}{" "}
        <button
          type="button"
          onClick={(event) => open(event)}
          className="text-brand-violet underline underline-offset-2"
        >
          {t("pageEmbed.open")}
        </button>
      </Notice>
    );
  }
  if (!blocksById) return <Skeleton label={t("pageEmbed.loading")} />;

  const headingText =
    target.headingBlockId && blocks?.[0] ? extractPlainText(blocks[0]).trim() : "";

  function handleContentClick(event: MouseEvent<HTMLDivElement>) {
    const chip =
      event.target instanceof Element ? event.target.closest("[data-page-link]") : null;
    const chipPageId = chip?.getAttribute("data-page-id");
    if (!chipPageId) return;
    // An embed inside an embed sits in the outer one's content, so the click would bubble there.
    event.stopPropagation();
    const chipPath = pageLinkPath(chipPageId, chip?.getAttribute("data-target-block"));
    if (opensInNewTab(event)) useTabsStore.getState().openTab(chipPath);
    else navigate(chipPath, { viewTransition: true });
  }

  return (
    <article
      aria-label={t("pageEmbed.region", { title })}
      className="border-border bg-card/40 rounded-lg border"
    >
      <header className="border-border flex items-center gap-2 border-b px-3 py-1.5 text-sm">
        <span className="text-muted-foreground shrink-0" aria-hidden="true">
          {page.icon ?? <FileText className="size-4" />}
        </span>
        <span dir="auto" className="min-w-0 truncate font-medium">
          {title}
        </span>
        {headingText && (
          <>
            <ChevronRight
              className="text-text-faint size-3.5 shrink-0 rtl:-scale-x-100"
              aria-hidden="true"
            />
            <span dir="auto" className="text-muted-foreground min-w-0 truncate">
              {headingText}
            </span>
          </>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="ms-auto shrink-0"
          aria-label={t("pageEmbed.openPage", { title })}
          onClick={(event) => open(event)}
        >
          {t("pageEmbed.open")}
          <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
        </Button>
      </header>

      {blocks === null ? (
        <p className="text-text-faint px-3 py-2.5 text-sm">{t("wikilink.headingMissing")}</p>
      ) : blocks.length === 0 ? (
        <p className="text-text-faint px-3 py-2.5 text-sm">{t("pageEmbed.empty")}</p>
      ) : (
        <>
          <div ref={bodyRef} className={isExpanded ? "" : `${CLIP_CLASS} overflow-hidden`}>
            {/* The text is stored markup, so its chips cannot carry their own handlers: the click is caught once, here. */}
            <div
              ref={contentRef}
              role="presentation"
              className="px-3 py-2"
              onClick={handleContentClick}
            >
              {/* A damaged source page must not take the page that embeds it down with it. */}
              <ErrorBoundary
                resetKeys={[shownBlocks]}
                fallback={
                  <Notice icon={<FileXCorner className="size-4" />}>
                    {t("pageEmbed.unavailable")}
                  </Notice>
                }
              >
                <EmbeddedBlockList
                  blocks={shownBlocks}
                  blocksById={blocksById}
                  missingBlockIds={missingBlockIds}
                  renderEmbed={(block) => (
                    <PageEmbedBlockView
                      content={block.content}
                      ancestors={[...ancestors, target.pageId]}
                    />
                  )}
                />
              </ErrorBoundary>
              {isTruncated && (
                <p className="text-text-faint pt-2 text-sm">
                  {t("pageEmbed.truncated", { count: MAX_EMBEDDED_BLOCKS })}
                </p>
              )}
            </div>
          </div>
          {(isClipped || isExpanded) && (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              aria-expanded={isExpanded}
              className="text-muted-foreground hover:text-foreground border-border focus-visible:ring-ring w-full border-t px-3 py-1.5 text-start text-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              {t(isExpanded ? "pageEmbed.showLess" : "pageEmbed.showMore")}
            </button>
          )}
        </>
      )}
    </article>
  );
}
