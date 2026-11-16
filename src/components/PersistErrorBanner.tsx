import { Download, Loader2 } from "lucide-react";
import { useSyncExternalStore } from "react";

import { persistence } from "@/api/persistence";
import { Button } from "@/components/ui/button";
import { useBackupDownload } from "@/hooks/useBackupDownload";
import { useT } from "@/i18n/useT";

/**
 * Shown while the device refuses to take a save (storage full or blocked). Edits are
 * still applied in memory, so the app looks fine — without this banner the person
 * would believe their work was kept. A backup file is the way to keep it anyway.
 */
export function PersistErrorBanner() {
  const t = useT();
  const failed = useSyncExternalStore(persistence.subscribe, persistence.saveFailed);
  const { busy, failed: backupFailed, download } = useBackupDownload();

  if (!failed) return null;

  return (
    <div
      role="alert"
      className="border-border bg-destructive/10 text-foreground flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2 text-sm print:hidden"
    >
      <p className="flex-[1_1_18rem]">
        {t("persist.message")} <span className="text-text-faint">{t("persist.notSaved")}</span>
        {backupFailed && <span className="text-destructive block">{t("backup.failed")}</span>}
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" disabled={busy} onClick={download}>
          {busy ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          {t("backup.download")}
        </Button>
        <Button size="sm" variant="outline" onClick={persistence.retrySave}>
          {t("persist.retry")}
        </Button>
      </div>
    </div>
  );
}
