import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./ErrorBoundary";
import { RecoveryScreen } from "./RecoveryScreen";
import * as backupApi from "@/api/backup";
import * as downloadFile from "@/lib/downloadFile";
import { useEditorStore } from "@/stores/useEditorStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";

const reload = vi.fn();
const exported = {
  workspace: { name: "My Workspace" },
  exportedAt: "2026-10-17T08:00:00.000Z",
} as backupApi.WorkspaceExport;

beforeEach(() => {
  reload.mockClear();
  vi.stubGlobal("location", { ...window.location, reload });
  vi.spyOn(downloadFile, "downloadTextFile").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useSettingsStore.getState().setDirection("ltr");
});

describe("RecoveryScreen", () => {
  it("explains what happened in plain words and offers the four ways out", () => {
    render(<RecoveryScreen onRetry={() => {}} />);

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download backup" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to workspace" })).toHaveAttribute(
      "href",
      "/w/default",
    );
  });

  it("is in Arabic when the interface is", () => {
    useSettingsStore.getState().setDirection("rtl");
    render(<RecoveryScreen onRetry={() => {}} />);

    expect(screen.getByRole("heading", { name: "حدث خطأ ما" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "تنزيل نسخة احتياطية" })).toBeInTheDocument();
  });

  it("retries on request", () => {
    const onRetry = vi.fn();
    render(<RecoveryScreen onRetry={onRetry} />);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("reloads on request, after handing over an edit that is still pending", () => {
    const clear = vi.spyOn(useEditorStore.getState(), "clear");
    render(<RecoveryScreen onRetry={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(clear).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(clear.mock.invocationCallOrder[0]).toBeLessThan(reload.mock.invocationCallOrder[0]);
  });

  it("still reloads when the editor cannot hand anything over", () => {
    vi.spyOn(useEditorStore.getState(), "clear").mockImplementation(() => {
      throw new Error("editor state is broken");
    });
    render(<RecoveryScreen onRetry={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("downloads a backup of the workspace and records that one was made", async () => {
    const exportWorkspace = vi.spyOn(backupApi, "exportWorkspace").mockResolvedValue(exported);
    useSettingsStore.setState({ lastBackupAt: null });
    render(<RecoveryScreen onRetry={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Download backup" }));

    await vi.waitFor(() => expect(downloadFile.downloadTextFile).toHaveBeenCalledTimes(1));
    expect(exportWorkspace).toHaveBeenCalledWith("default");
    const [filename, content, mime] = vi.mocked(downloadFile.downloadTextFile).mock.calls[0];
    expect(filename).toBe("loom-my-workspace-2026-10-17.json");
    expect(JSON.parse(content)).toEqual(exported);
    expect(mime).toBe("application/json");
    expect(useSettingsStore.getState().lastBackupAt).not.toBeNull();
  });

  it("says so, in generic words, when the backup cannot be made", async () => {
    vi.spyOn(backupApi, "exportWorkspace").mockRejectedValue(
      new Error("TypeError: x is not iterable at /src/api/backup.ts:42"),
    );
    render(<RecoveryScreen onRetry={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Download backup" }));

    expect(await screen.findByText("Couldn't create a backup.")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("not iterable");
    expect(downloadFile.downloadTextFile).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Download backup" })).toBeEnabled();
  });

  it("is disabled while the backup is being made, so it cannot be started twice", async () => {
    let finish: (value: backupApi.WorkspaceExport) => void = () => {};
    vi.spyOn(backupApi, "exportWorkspace").mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<RecoveryScreen onRetry={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Download backup" }));

    expect(screen.getByRole("button", { name: "Download backup" })).toBeDisabled();
    finish(exported);
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Download backup" })).toBeEnabled(),
    );
  });

  it("never shows what was thrown, when used as the fallback of a boundary", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Bomb(): never {
      throw new Error("Cannot read properties of undefined (reading 'secretField')");
    }

    const { container } = render(
      <ErrorBoundary fallback={({ reset }) => <RecoveryScreen onRetry={reset} />}>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(container).not.toHaveTextContent("secretField");
    expect(container).not.toHaveTextContent("Cannot read");
  });

  it("has no accessibility violations, in either direction", async () => {
    const { container } = render(<RecoveryScreen onRetry={() => {}} />);
    await expectNoA11yViolations(container);
    cleanup();

    useSettingsStore.getState().setDirection("rtl");
    const rtl = render(<RecoveryScreen onRetry={() => {}} />);
    await expectNoA11yViolations(rtl.container);
  });
});
