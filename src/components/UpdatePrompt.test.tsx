import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UpdatePrompt } from "./UpdatePrompt";
import { ToastContext } from "@/hooks/useToast";

const sw = vi.hoisted(() => ({ useRegisterSW: vi.fn() }));
vi.mock("virtual:pwa-register/react", () => sw);

const toast = vi.fn();
const toastApi = { toast };
const setNeedsRefresh = vi.fn();
const updateServiceWorker = vi.fn();

function mockServiceWorker(needsRefresh: boolean) {
  sw.useRegisterSW.mockReturnValue({
    needRefresh: [needsRefresh, setNeedsRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker,
  });
}

function renderPrompt() {
  return render(
    <ToastContext.Provider value={toastApi}>
      <UpdatePrompt />
    </ToastContext.Provider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("UpdatePrompt", () => {
  it("renders nothing while no new version is waiting", () => {
    mockServiceWorker(false);
    renderPrompt();

    expect(screen.queryByText("A new version of Loom is available.")).not.toBeInTheDocument();
  });

  it("reloads into the new version only when the person presses Reload", () => {
    mockServiceWorker(true);
    renderPrompt();
    expect(updateServiceWorker).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it("hides the prompt without reloading when dismissed", () => {
    mockServiceWorker(true);
    renderPrompt();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(setNeedsRefresh).toHaveBeenCalledWith(false);
    expect(updateServiceWorker).not.toHaveBeenCalled();
  });

  it("tells the person once Loom can work offline", () => {
    mockServiceWorker(false);
    renderPrompt();

    const options = sw.useRegisterSW.mock.calls[0][0] as { onOfflineReady: () => void };
    options.onOfflineReady();

    expect(toast).toHaveBeenCalledWith("Loom is ready to work offline.", "success");
  });
});
