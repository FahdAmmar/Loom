import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { initDb } from "@/api/_mockDb";
import { App } from "@/App";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { renderRecoveryScreen } from "@/components/renderRecoveryScreen";
import { logCaughtError, logUncaughtError } from "@/errorReporting";
import { loadLocale, localeFromDirection } from "@/i18n";
import { useSettingsStore } from "@/stores/useSettingsStore";

import "@fontsource-variable/noto-sans-arabic/wght.css";
import "@/index.css";

// Hydrate the in-memory database from IndexedDB (or migrate a pre-existing
// localStorage copy) before the first render, so the app never briefly
// shows a fresh demo seed before swapping in the real persisted data.
// The saved interface language is fetched in parallel; if that fails (offline
// with no cached copy) the app starts in English rather than not starting.
const savedLocale = localeFromDirection(useSettingsStore.getState().direction);
Promise.all([initDb(), loadLocale(savedLocale).catch(() => undefined)]).then(() => {
  createRoot(document.getElementById("root")!, {
    onCaughtError: logCaughtError,
    onUncaughtError: logUncaughtError,
  }).render(
    <StrictMode>
      {/* Last resort: the shell has its own boundary around each page, so this one only
          catches what breaks the shell itself (or the router). */}
      <ErrorBoundary fallback={renderRecoveryScreen}>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
});
