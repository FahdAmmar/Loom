import { useEffect, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";

import * as pagesApi from "@/api/pages";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/EmptyState";
import { useToast } from "@/hooks/useToast";
import { usePageStore } from "@/stores/usePageStore";
import type { Page } from "@/types/entities";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useT } from "@/i18n/useT";
import { WORKSPACE_ID } from "@/lib/workspace";

const DATE_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };

export function TrashRoute() {
  const { toast } = useToast();
  const t = useT();
  useDocumentTitle(t("nav.trash"));
  const restorePage = usePageStore((s) => s.restorePage);
  const [trashedPages, setTrashedPages] = useState<Page[] | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [confirmingEmpty, setConfirmingEmpty] = useState(false);

  function reload() {
    pagesApi.listTrashedPages(WORKSPACE_ID).then(setTrashedPages);
  }

  useEffect(reload, []);

  async function handleRestore(page: Page) {
    await restorePage(page.id);
    setTrashedPages((prev) => prev?.filter((p) => p.id !== page.id) ?? null);
    toast(t("trash.restored", { title: page.title || t("common.untitled") }), "success");
  }

  async function handlePermanentlyDelete() {
    const id = confirmingDeleteId;
    setConfirmingDeleteId(null);
    if (!id) return;
    await pagesApi.permanentlyDeletePage(id);
    setTrashedPages((prev) => prev?.filter((p) => p.id !== id) ?? null);
    toast(t("trash.deletedForever"), "success");
  }

  async function handleEmptyTrash() {
    setConfirmingEmpty(false);
    await pagesApi.emptyTrash(WORKSPACE_ID);
    setTrashedPages([]);
    toast(t("trash.emptied"), "success");
  }

  if (trashedPages === null) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10" aria-hidden="true">
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-muted h-12 animate-pulse rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  if (trashedPages.length === 0) {
    return (
      <>
        <EmptyState
          as="h1"
          icon={<Trash2 className="size-5" />}
          title={t("trash.emptyTitle")}
          description={t("trash.emptyDescription")}
        />
      </>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{t("nav.trash")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t("trash.intro")}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setConfirmingEmpty(true)}>
          {t("trash.empty")}
        </Button>
      </div>

      <ul className="mt-6 flex flex-col gap-1">
        {trashedPages.map((page) => (
          <li
            key={page.id}
            className="border-border flex items-center justify-between gap-3 rounded-md border px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="text-foreground truncate text-sm font-medium">
                {page.title || t("common.untitled")}
              </p>
              {page.deletedAt && (
                <p className="text-text-faint text-xs">
                  {t("trash.deletedOn", {
                    date: new Intl.DateTimeFormat(undefined, DATE_FORMAT).format(
                      new Date(page.deletedAt),
                    ),
                  })}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => handleRestore(page)}>
                <RotateCcw className="size-3.5" />
                {t("common.restore")}
              </Button>
              <button
                type="button"
                onClick={() => setConfirmingDeleteId(page.id)}
                aria-label={t("trash.deleteForeverLabel", {
                  title: page.title || t("common.untitled"),
                })}
                title={t("trash.deleteForever")}
                className="text-muted-foreground hover:text-destructive flex size-8 items-center justify-center rounded-md"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={confirmingDeleteId !== null}
        title={t("trash.deleteTitle")}
        description={t("trash.deleteDescription")}
        confirmLabel={t("trash.deleteForever")}
        variant="destructive"
        onConfirm={handlePermanentlyDelete}
        onCancel={() => setConfirmingDeleteId(null)}
      />

      <ConfirmDialog
        open={confirmingEmpty}
        title={t("trash.emptyConfirmTitle")}
        description={
          trashedPages.length === 1
            ? t("trash.emptyConfirmOne")
            : t("trash.emptyConfirmMany", { count: trashedPages.length })
        }
        confirmLabel={t("trash.empty")}
        variant="destructive"
        onConfirm={handleEmptyTrash}
        onCancel={() => setConfirmingEmpty(false)}
      />
    </div>
  );
}
