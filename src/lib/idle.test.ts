import { afterEach, describe, expect, it, vi } from "vitest";

import { prefersSavedData, runWhenIdle } from "@/lib/idle";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("runWhenIdle", () => {
  it("uses requestIdleCallback when the browser has it", () => {
    const request = vi.fn(() => 7);
    const cancel = vi.fn();
    vi.stubGlobal("requestIdleCallback", request);
    vi.stubGlobal("cancelIdleCallback", cancel);
    const task = vi.fn();

    const stop = runWhenIdle(task, 500);
    expect(request).toHaveBeenCalledWith(task, { timeout: 500 });

    stop();
    expect(cancel).toHaveBeenCalledWith(7);
  });

  it("falls back to a timer where requestIdleCallback is missing, and can be cancelled", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", undefined);
    const ran = vi.fn();
    const cancelled = vi.fn();

    runWhenIdle(ran);
    runWhenIdle(cancelled)();
    vi.runAllTimers();

    expect(ran).toHaveBeenCalledOnce();
    expect(cancelled).not.toHaveBeenCalled();
  });
});

describe("prefersSavedData", () => {
  it("is true only when the connection asks to save data", () => {
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    expect(prefersSavedData()).toBe(true);
    vi.stubGlobal("navigator", { connection: { saveData: false } });
    expect(prefersSavedData()).toBe(false);
    vi.stubGlobal("navigator", {});
    expect(prefersSavedData()).toBe(false);
  });
});
