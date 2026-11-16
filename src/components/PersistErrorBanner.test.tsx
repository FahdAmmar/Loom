import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PersistErrorBanner } from "./PersistErrorBanner";
import { initDb, mockDb } from "@/api/_mockDb";
import * as backupApi from "@/api/backup";
import * as idb from "@/api/idbStorage";
import * as downloadFile from "@/lib/downloadFile";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";

function renameFirstPage(title: string) {
  const db = mockDb.read();
  const [first] = Object.values(db.pages);
  mockDb.write({ ...db, pages: { ...db.pages, [first.id]: { ...first, title } } });
}

async function failASave() {
  vi.spyOn(idb, "idbCommitIfRevision").mockRejectedValue(
    new DOMException("The quota has been exceeded.", "QuotaExceededError"),
  );
  renameFirstPage("Too big to save");
  await act(async () => {
    await mockDb.whenPersisted();
  });
}

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await idb.idbDelete("loom-db-rev");
  await initDb();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useSettingsStore.getState().setDirection("ltr");
});

describe("PersistErrorBanner", () => {
  it("renders nothing while saving works", () => {
    const { container } = render(<PersistErrorBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("appears as an alert, with what is at stake, when the device refuses a save", async () => {
    render(<PersistErrorBanner />);

    await failASave();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Couldn't save to this device. Storage may be full.");
    expect(alert).toHaveTextContent("Recent changes will be lost");
    expect(alert).not.toHaveTextContent("QuotaExceededError");
  });

  it("is in Arabic when the interface is", async () => {
    useSettingsStore.getState().setDirection("rtl");
    render(<PersistErrorBanner />);

    await failASave();

    expect(screen.getByRole("alert")).toHaveTextContent("تعذّر الحفظ على هذا الجهاز");
    expect(screen.getByRole("button", { name: "تنزيل نسخة احتياطية" })).toBeInTheDocument();
  });

  it("downloads a backup on request", async () => {
    vi.spyOn(downloadFile, "downloadTextFile").mockImplementation(() => {});
    const exportWorkspace = vi.spyOn(backupApi, "exportWorkspace").mockResolvedValue({
      workspace: { name: "Mine" },
      exportedAt: "2026-10-17T08:00:00.000Z",
    } as backupApi.WorkspaceExport);
    render(<PersistErrorBanner />);
    await failASave();

    fireEvent.click(screen.getByRole("button", { name: "Download backup" }));

    await vi.waitFor(() => expect(downloadFile.downloadTextFile).toHaveBeenCalledTimes(1));
    expect(exportWorkspace).toHaveBeenCalledWith("default");
  });

  it("tells the person when even the backup could not be made", async () => {
    vi.spyOn(backupApi, "exportWorkspace").mockRejectedValue(new Error("internal detail"));
    render(<PersistErrorBanner />);
    await failASave();

    fireEvent.click(screen.getByRole("button", { name: "Download backup" }));

    expect(await screen.findByText("Couldn't create a backup.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).not.toHaveTextContent("internal detail");
  });

  it("tries saving again on request, and goes away once that works", async () => {
    render(<PersistErrorBanner />);
    await failASave();
    vi.mocked(idb.idbCommitIfRevision).mockRestore();

    fireEvent.click(screen.getByRole("button", { name: "Try saving again" }));
    await act(async () => {
      await mockDb.whenPersisted();
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stays when trying again fails again", async () => {
    render(<PersistErrorBanner />);
    await failASave();

    fireEvent.click(screen.getByRole("button", { name: "Try saving again" }));
    await act(async () => {
      await mockDb.whenPersisted();
    });

    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("offers real buttons that can take focus, and has no accessibility violations", async () => {
    const { container } = render(<PersistErrorBanner />);
    await failASave();

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.tagName)).toEqual(["BUTTON", "BUTTON"]);
    for (const button of buttons) {
      button.focus();
      expect(button).toHaveFocus();
    }
    await expectNoA11yViolations(container);
  });
});
