import { useState } from "react";

import { exportWorkspace } from "@/api/backup";
import { downloadTextFile, slugify } from "@/lib/downloadFile";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { WORKSPACE_ID } from "@/lib/workspace";

/** Downloads the whole workspace as a JSON file and records that a backup was made.
 * Throws if the export fails; callers decide how to tell the person. */
export async function downloadWorkspaceBackup(): Promise<void> {
  const data = await exportWorkspace(WORKSPACE_ID);
  downloadTextFile(
    `loom-${slugify(data.workspace.name, "workspace")}-${data.exportedAt.slice(0, 10)}.json`,
    JSON.stringify(data, null, 2),
    "application/json",
  );
  useSettingsStore.getState().markBackupDone();
}

/** State for a "Download backup" button that must work even when the rest of the app
 * does not (the recovery screen, the save-failure banner). */
export function useBackupDownload() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      await downloadWorkspaceBackup();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return { busy, failed, download };
}
