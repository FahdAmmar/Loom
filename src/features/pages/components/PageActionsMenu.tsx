import { useState } from "react";
import {
  Copy,
  FileCode,
  FileDown,
  ExternalLink,
  MoreHorizontal,
  PanelRight,
  Plus,
  Printer,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import { useNavigate } from "react-router";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import * as blocksApi from "@/api/blocks";
import * as templatesApi from "@/api/templates";
import { createEmbedTargetLabeler, pageToMarkdown } from "@/features/markdown/exportMarkdown";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useTabActions } from "@/hooks/useTabActions";
import { useT } from "@/i18n/useT";
import { downloadTextFile } from "@/lib/downloadFile";
import { toSafeFileName } from "@/lib/fileName";
import { SPLIT_MEDIA_QUERY } from "@/lib/splitView";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useSplitViewStore } from "@/stores/useSplitViewStore";
import { getDescendantIds } from "@/lib/tree";
import { useToast } from "@/hooks/useToast";
import { usePageStore } from "@/stores/usePageStore";
import { WORKSPACE_ID } from "@/lib/workspace";

interface PageActionsMenuProps {
  pageId: string;
  pageTitle: string;
  triggerClassName?: string;
  /** Called after a successful delete — e.g. to navigate away from a page that no longer exists. */
  onDeleted?: () => void;
}

export function PageActionsMenu({
  pageId,
  pageTitle,
  triggerClassName,
  onDeleted,
}: PageActionsMenuProps) {
  const navigate = useNavigate();
  const pagesById = usePageStore((s) => s.pagesById);
  const isFavorite = usePageStore((s) => Boolean(s.pagesById[pageId]?.isFavorite));
  const createPage = usePageStore((s) => s.createPage);
  const duplicatePage = usePageStore((s) => s.duplicatePage);
  const deletePage = usePageStore((s) => s.deletePage);
  const undoDeletePage = usePageStore((s) => s.undoDeletePage);
  const toggleFavorite = usePageStore((s) => s.toggleFavorite);
  const { toast } = useToast();
  const t = useT();
  const direction = useSettingsStore((s) => s.direction);
  const { open: openTab } = useTabActions();
  const openInSplit = useSplitViewStore((s) => s.open);
  const canSplit = useMediaQuery(SPLIT_MEDIA_QUERY);
  const [isConfirmingDelete, setConfirmingDelete] = useState(false);

  const descendantCount = getDescendantIds(pagesById, pageId).length;

  function handleOpenInNewTab() {
    openTab(`/w/${WORKSPACE_ID}/p/${pageId}`, { background: false });
  }

  async function handleAddSubpage() {
    const child = await createPage(WORKSPACE_ID, pageId);
    navigate(`/w/${WORKSPACE_ID}/p/${child.id}`, { viewTransition: true });
  }

  async function handleSaveAsTemplate() {
    await templatesApi.createTemplateFromPage(pageId, WORKSPACE_ID, pageTitle);
    toast(t("page.savedAsTemplate", { title: pageTitle }), "success");
  }

  function handlePrint() {
    // Wait a frame so the closing menu is gone before the browser snapshots the page.
    requestAnimationFrame(() => window.print());
  }

  async function handleExport(format: "markdown" | "html") {
    try {
      const blocks = await blocksApi.listBlocks(pageId);
      const markdown = pageToMarkdown(pageTitle, pageId, blocks, {
        tocAsList: format === "html",
        embedTarget: createEmbedTargetLabeler(Object.values(pagesById), blocks),
      });
      const baseName = toSafeFileName(pageTitle);
      if (format === "markdown") {
        downloadTextFile(`${baseName}.md`, markdown, "text/markdown;charset=utf-8");
      } else {
        // Loaded on demand: the Markdown parser is only needed for this export.
        const { markdownToHtmlDocument } = await import("@/features/markdown/exportHtml");
        const html = markdownToHtmlDocument(pageTitle, markdown, { dir: direction });
        downloadTextFile(`${baseName}.html`, html, "text/html;charset=utf-8");
      }
      toast(t("export.done", { title: pageTitle }), "success");
    } catch {
      toast(t("export.failed"), "error");
    }
  }

  async function handleDuplicate() {
    const copy = await duplicatePage(pageId);
    navigate(`/w/${WORKSPACE_ID}/p/${copy.id}`, { viewTransition: true });
  }

  function handleDeleteSelect() {
    // Radix returns focus to the menu trigger when it closes; opening the
    // dialog in the very same tick fights that focus-return. Deferring one
    // tick lets the menu finish closing first — the standard workaround for
    // "open a dialog from a menu item."
    setTimeout(() => setConfirmingDelete(true), 0);
  }

  async function handleConfirmDelete() {
    setConfirmingDelete(false);
    const snapshot = await deletePage(pageId);
    onDeleted?.();
    toast(t("page.deleted", { title: pageTitle }), "default", {
      label: t("history.undo"),
      onClick: () => undoDeletePage(snapshot),
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={triggerClassName}
            aria-label={t("page.moreActions", { title: pageTitle })}
          >
            <MoreHorizontal className="size-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => toggleFavorite(pageId)}>
            {isFavorite ? <StarOff className="size-3.5" /> : <Star className="size-3.5" />}
            {isFavorite ? t("page.unfavorite") : t("page.favorite")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleOpenInNewTab}>
            <ExternalLink className="size-3.5" />
            {t("tabs.openInNewTab")}
          </DropdownMenuItem>
          {canSplit && (
            <DropdownMenuItem onSelect={() => openInSplit(pageId)}>
              <PanelRight className="size-3.5" />
              {t("split.open")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={handleAddSubpage}>
            <Plus className="size-3.5" />
            {t("page.addSubpage")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleSaveAsTemplate}>
            <Plus className="size-3.5" />
            {t("page.saveAsTemplate")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleDuplicate}>
            <Copy className="size-3.5" />
            {t("page.duplicate")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handlePrint}>
            <Printer className="size-3.5" />
            {t("page.print")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => handleExport("markdown")}>
            <FileDown className="size-3.5" />
            {t("export.markdown")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => handleExport("html")}>
            <FileCode className="size-3.5" />
            {t("export.html")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={handleDeleteSelect}>
            <Trash2 className="size-3.5" />
            {t("common.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={isConfirmingDelete}
        title={t("page.deleteTitle", { title: pageTitle })}
        description={
          descendantCount === 0
            ? t("page.deleteDescription")
            : descendantCount === 1
              ? t("page.deleteDescriptionOne")
              : t("page.deleteDescriptionMany", { count: descendantCount })
        }
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmingDelete(false)}
      />
    </>
  );
}
