import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronRight, FileText, GripVertical, Plus } from "lucide-react";
import { NavLink, useNavigate } from "react-router";

import { PageActionsMenu } from "@/features/pages/components/PageActionsMenu";
import { tabLinkProps } from "@/hooks/tabLinkProps";
import { cn } from "@/lib/utils";
import { usePageStore } from "@/stores/usePageStore";
import { useSidebarStore } from "@/stores/useSidebarStore";
import type { Page } from "@/types/entities";
import { useT } from "@/i18n/useT";
import { WORKSPACE_ID } from "@/lib/workspace";

interface PageTreeItemProps {
  page: Page;
  depth: number;
  hasChildren: boolean;
  onNavigate?: () => void;
}

export function PageTreeItem({ page, depth, hasChildren, onNavigate }: PageTreeItemProps) {
  const t = useT();
  const navigate = useNavigate();
  const createPage = usePageStore((s) => s.createPage);

  const isCollapsed = useSidebarStore((s) => Boolean(s.collapsedPageIds[page.id]));
  const toggleExpanded = useSidebarStore((s) => s.togglePageExpanded);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: page.id,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const pagePath = `/w/${WORKSPACE_ID}/p/${page.id}`;

  async function handleAddSubpage() {
    const child = await createPage(WORKSPACE_ID, page.id);
    if (isCollapsed) toggleExpanded(page.id);
    navigate(`/w/${WORKSPACE_ID}/p/${child.id}`, { viewTransition: true });
    onNavigate?.();
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group hover:bg-accent flex items-center rounded-md pe-1",
        isDragging && "opacity-40",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t("tree.drag", { title: page.title })}
        className="text-text-faint hover:text-foreground flex size-5 shrink-0 cursor-grab touch-none items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
        style={{ marginInlineStart: depth * 12 }}
      >
        <GripVertical className="size-3.5" />
      </button>

      <button
        type="button"
        onClick={() => toggleExpanded(page.id)}
        className={cn(
          "text-muted-foreground flex size-6 shrink-0 items-center justify-center",
          !hasChildren && "invisible",
        )}
        aria-label={isCollapsed ? t("common.expand") : t("common.collapse")}
        aria-expanded={!isCollapsed}
      >
        <ChevronRight
          className={cn(
            "size-3.5 transition-transform rtl:-scale-x-100",
            !isCollapsed && "rotate-90",
          )}
        />
      </button>

      <NavLink
        to={pagePath}
        {...tabLinkProps(pagePath, onNavigate)}
        viewTransition
        className={({ isActive }) =>
          cn(
            "text-muted-foreground flex min-w-0 flex-1 items-center gap-2 rounded-md py-1.5 pe-1 text-sm",
            isActive && "text-foreground font-medium",
          )
        }
      >
        {page.icon ? (
          <span className="flex size-3.5 shrink-0 items-center justify-center text-sm leading-none">
            {page.icon}
          </span>
        ) : (
          <FileText className="size-3.5 shrink-0" />
        )}
        <span dir="auto" className="truncate">
          {page.title}
        </span>
      </NavLink>

      <button
        type="button"
        onClick={handleAddSubpage}
        className="text-muted-foreground hover:bg-secondary flex size-6 shrink-0 items-center justify-center rounded opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
        aria-label={t("tree.addInside", { title: page.title })}
        title={t("page.addSubpage")}
      >
        <Plus className="size-3.5" />
      </button>

      <PageActionsMenu
        pageId={page.id}
        pageTitle={page.title}
        triggerClassName="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 hover:bg-secondary group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100"
      />
    </div>
  );
}
