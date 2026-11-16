/**
 * Test stand-in for `virtual:pwa-register/react`, wired in through `test.alias` in vite.config.ts.
 * The real module is virtual: vite-plugin-pwa resolves it to the non-absolute id
 * `/@vite-plugin-pwa/virtual:pwa-register/react`, which Vitest turns into a `file:///@vite-plugin-pwa/...`
 * URL. Node accepts that on Linux and macOS but rejects it on Windows (no drive letter), so every
 * suite that imported `UpdatePrompt` failed there. No service worker exists in jsdom anyway.
 */
export function useRegisterSW() {
  return {
    needRefresh: [false, () => {}] as const,
    offlineReady: [false, () => {}] as const,
    updateServiceWorker: async () => {},
  };
}
