import { Download, Loader2, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { useBackupDownload } from "@/hooks/useBackupDownload";
import { useT } from "@/i18n/useT";
import { WORKSPACE_ID } from "@/lib/workspace";
import { useEditorStore } from "@/stores/useEditorStore";

export interface RecoveryScreenProps {
  /** Renders what crashed again. */
  onRetry: () => void;
}

/**
 * What replaces a page (or, as a last resort, the whole app) after a render error.
 * It deliberately says nothing about the error: stack traces and internal messages
 * help nobody here and leak implementation detail. They go to the console instead.
 * It uses only plain elements for navigation, so it still works outside the router.
 */
export function RecoveryScreen({ onRetry }: RecoveryScreenProps) {
  const t = useT();
  const { busy, failed, download } = useBackupDownload();
  const heading = useRef<HTMLHeadingElement>(null);

  // The page the person was on is gone; put them at the explanation.
  useEffect(() => heading.current?.focus(), []);

  function reload() {
    try {
      useEditorStore.getState().clear(); // hands over any edit that is still debounced
    } catch {
      // The editor's state may be what broke; reloading is the way out either way.
    }
    location.reload();
  }

  return (
    <section className="flex min-h-full flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
        <TriangleAlert className="size-6" aria-hidden="true" />
      </div>
      <h1 ref={heading} tabIndex={-1} className="text-foreground text-lg font-semibold">
        {t("recovery.title")}
      </h1>
      <p className="text-muted-foreground max-w-md text-sm">{t("recovery.message")}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button onClick={onRetry}>{t("recovery.retry")}</Button>
        <Button variant="outline" onClick={reload}>
          {t("recovery.reload")}
        </Button>
        <Button variant="outline" disabled={busy} onClick={download}>
          {busy ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          {t("backup.download")}
        </Button>
        <a href={`/w/${WORKSPACE_ID}`} className={buttonVariants({ variant: "outline" })}>
          {t("recovery.home")}
        </a>
      </div>
      {failed && <output className="text-destructive text-sm">{t("backup.failed")}</output>}
    </section>
  );
}
