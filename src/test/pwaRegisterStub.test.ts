import { describe, expect, it } from "vitest";
import { useRegisterSW as virtualUseRegisterSW } from "virtual:pwa-register/react";

import { useRegisterSW as stubUseRegisterSW } from "./pwaRegisterStub";

describe("virtual:pwa-register/react in tests", () => {
  // Regression: on Windows the plugin's virtual module made every suite that imports
  // `UpdatePrompt` (AppShell) fail with "The argument 'filename' must be a file URL ...".
  // Linux would not show that failure, so this checks the cause instead: the alias must win.
  it("resolves to the local stub, never to the vite-plugin-pwa virtual module", () => {
    expect(virtualUseRegisterSW).toBe(stubUseRegisterSW);
  });

  it("reports no waiting update and no offline-ready state", () => {
    const { needRefresh, offlineReady } = stubUseRegisterSW();
    expect(needRefresh[0]).toBe(false);
    expect(offlineReady[0]).toBe(false);
  });
});
