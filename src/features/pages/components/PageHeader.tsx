import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { UndoRedoButtons } from "@/features/editor/components/UndoRedoButtons";
import { CoverPicker } from "@/features/pages/components/CoverPicker";
import { IconPicker } from "@/features/pages/components/IconPicker";
import { PageActionsMenu } from "@/features/pages/components/PageActionsMenu";
import { PageStats } from "@/features/pages/components/PageStats";
import { PageStyleButton } from "@/features/pages/components/PageStyleDialog";
import { PageAliases } from "@/features/pages/components/PageAliases";
import { PageProperties } from "@/features/pages/components/PageProperties";
import { PageTags } from "@/features/pages/components/PageTags";
import { usePageLayout } from "@/hooks/usePageLayout";
import { coverBackground } from "@/lib/covers";
import { getAncestors } from "@/lib/tree";
import { usePageStore } from "@/stores/usePageStore";
import { useEditorStore } from "@/stores/useEditorStore";
import type { Page } from "@/types/entities";
import { useT } from "@/i18n/useT";
import { WORKSPACE_ID } from "@/lib/workspace";

function SaveStatusIndicator() {
  const t = useT();
  const saveStatus = useEditorStore((s) => s.saveStatus);
  if (saveStatus === "idle") return null;
  return (
    <output className="text-text-faint shrink-0 text-xs print:hidden">
      {saveStatus === "saving"
        ? t("save.saving")
        : saveStatus === "saved"
          ? t("save.saved")
          : t("save.failed")}
    </output>
  );
}

export function PageHeader({ page }: { page: Page }) {
  const t = useT();
  const navigate = useNavigate();
  const pagesById = usePageStore((s) => s.pagesById);
  const renamePage = usePageStore((s) => s.renamePage);
  const setPageIcon = usePageStore((s) => s.setPageIcon);
  const setPageCover = usePageStore((s) => s.setPageCover);
  const { widthClass, fontClass } = usePageLayout(page.id);
  const [title, setTitle] = useState(page.title);

  const ancestors = getAncestors(pagesById, page.id);

  function commitTitle() {
    const trimmed = title.trim();
    if (trimmed && trimmed !== page.title) {
      renamePage(page.id, trimmed);
    } else {
      setTitle(page.title);
    }
  }

  return (
    <div className="border-border border-b">
      {coverBackground(page.cover) && (
        <div
          aria-hidden="true"
          className="h-28 w-full sm:h-36"
          style={{ background: coverBackground(page.cover) }}
        />
      )}
      <div className="px-6 py-4">
        <div className={`mx-auto ${widthClass} ${fontClass}`}>
          <nav
            aria-label={t("breadcrumb.label")}
            className="text-muted-foreground flex flex-wrap items-center gap-1 text-sm"
          >
            <Link viewTransition to={`/w/${WORKSPACE_ID}`} className="hover:text-foreground">
              {t("home.title")}
            </Link>
            {ancestors.map((ancestor) => (
              <span key={ancestor.id} className="flex items-center gap-1">
                <ChevronRight className="size-3.5 shrink-0 rtl:-scale-x-100" />
                <Link
                  viewTransition
                  to={`/w/${WORKSPACE_ID}/p/${ancestor.id}`}
                  className="hover:text-foreground truncate"
                >
                  {ancestor.title}
                </Link>
              </span>
            ))}
          </nav>

          {/* On a narrow screen the actions wrap under the title instead of squeezing it. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="flex min-w-0 flex-1 basis-60 items-center gap-2">
              <IconPicker icon={page.icon} onChange={(icon) => setPageIcon(page.id, icon)} />
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                aria-label={t("page.titleLabel")}
                dir="auto"
                placeholder={t("common.untitled")}
                className="text-foreground focus-visible:bg-accent -mx-1 min-w-0 flex-1 rounded-md bg-transparent px-1 text-2xl font-semibold outline-none"
              />
            </div>
            <div className="ms-auto flex shrink-0 items-center gap-2">
              <SaveStatusIndicator />
              <UndoRedoButtons />
              <CoverPicker
                cover={page.cover}
                onChange={(cover) => setPageCover(page.id, cover)}
              />
              <PageStyleButton pageId={page.id} />
              <PageActionsMenu
                pageId={page.id}
                pageTitle={page.title}
                onDeleted={() => navigate(`/w/${WORKSPACE_ID}`, { viewTransition: true })}
                triggerClassName="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground print:hidden"
              />
            </div>
          </div>

          <PageStats pageId={page.id} />
          <PageTags pageId={page.id} />
          <PageAliases page={page} />
          <PageProperties pageId={page.id} />
        </div>
      </div>
    </div>
  );
}
