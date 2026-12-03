import { FilePlus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";

import * as backupApi from "@/api/backup";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { WorkspaceHome } from "@/features/workspace/components/WorkspaceHome";
import { usePageStore } from "@/stores/usePageStore";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useT } from "@/i18n/useT";
import { WORKSPACE_ID } from "@/lib/workspace";

export function WorkspaceRoute() {
  const t = useT();
  useDocumentTitle(t("home.title"));
  const workspaceId = useParams().workspaceId ?? WORKSPACE_ID;
  const pagesById = usePageStore((s) => s.pagesById);
  const isLoading = usePageStore((s) => s.isLoading);
  const createPage = usePageStore((s) => s.createPage);
  const navigate = useNavigate();
  const [isResetting, setResetting] = useState(false);

  const hasPages = Object.keys(pagesById).length > 0;

  if (isLoading) return null;

  async function handleNewPage() {
    const page = await createPage(workspaceId, null);
    navigate(`/w/${workspaceId}/p/${page.id}`, { viewTransition: true });
  }

  async function handleLoadDemoContent() {
    setResetting(true);
    await backupApi.resetWorkspaceToDemoContent();
    // A full reload guarantees every store reflects the freshly-loaded data.
    window.location.assign(`/w/${workspaceId}`);
  }

  if (!hasPages) {
    return (
      <EmptyState
        as="h1"
        icon={<FilePlus className="size-5" />}
        title={t("workspace.firstTitle")}
        description={t("workspace.firstDescription")}
        action={
          <div className="mt-2 flex items-center gap-2">
            <Button size="sm" onClick={handleNewPage}>
              {t("page.new")}
            </Button>
            <Button size="sm" variant="outline" onClick={handleLoadDemoContent}>
              {isResetting ? (
                <RotateCcw className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              {t("workspace.loadDemo")}
            </Button>
          </div>
        }
      />
    );
  }

  return <WorkspaceHome workspaceId={workspaceId} onNewPage={handleNewPage} />;
}
