import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PersistErrorBanner } from "@/components/PersistErrorBanner";
import { renderRecoveryScreen } from "@/components/renderRecoveryScreen";
import { ShortcutsDialog } from "@/components/ShortcutsDialog";
import { StaleTabBanner } from "@/components/StaleTabBanner";
import { ToastProvider } from "@/components/ui/toast";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { TourDialog } from "@/features/onboarding/TourDialog";
import { useGlobalShortcuts } from "@/hooks/useGlobalShortcuts";
import { usePrintLightTheme } from "@/hooks/usePrintLightTheme";
import { useTabShortcuts } from "@/hooks/useTabShortcuts";
import { useTabsSync } from "@/hooks/useTabsSync";
import { prefersSavedData, runWhenIdle } from "@/lib/idle";
import { useFocusModeStore } from "@/stores/useFocusModeStore";
import { useOnboardingStore } from "@/stores/useOnboardingStore";
import { usePageStore } from "@/stores/usePageStore";
import { useSearchStore } from "@/stores/useSearchStore";
import { useShortcutsDialogStore } from "@/stores/useShortcutsDialogStore";
import { useTagStore } from "@/stores/useTagStore";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";
import { useT } from "@/i18n/useT";

import { FocusModeExit } from "./FocusModeExit";
import { Sidebar } from "./Sidebar";
import { TabBar } from "./TabBar";
import { Topbar } from "./Topbar";
import { WORKSPACE_ID } from "@/lib/workspace";

// The palette (and the fuzzy-search library behind it) is only needed once someone searches.
const loadCommandPalette = () => import("@/features/search/components/CommandPalette");
const CommandPalette = lazy(() =>
  loadCommandPalette().then((m) => ({ default: m.CommandPalette })),
);
// Same chunk the page route loads; opening the first page is the most common next step.
const loadEditor = () => import("@/features/editor/components/Editor");

export function AppShell() {
  const loadWorkspace = useWorkspaceStore((s) => s.loadWorkspace);
  const loadPages = usePageStore((s) => s.loadPages);
  const loadTags = useTagStore((s) => s.loadTags);
  const isShortcutsOpen = useShortcutsDialogStore((s) => s.isOpen);
  const closeShortcuts = useShortcutsDialogStore((s) => s.close);
  const isFocused = useFocusModeStore((s) => s.isFocused);
  const isPaletteOpen = useSearchStore((s) => s.isCommandPaletteOpen);
  const [isPaletteMounted, setPaletteMounted] = useState(false);
  const location = useLocation();
  const t = useT();
  useGlobalShortcuts();
  useTabShortcuts();
  useTabsSync();
  usePrintLightTheme();

  // A first visit gets the welcome tour once; after that it's opt-in (Settings / palette).
  useEffect(() => {
    const { hasSeenTour, open } = useOnboardingStore.getState();
    if (!hasSeenTour) open();
  }, []);

  // Mounted for good on the first open, so closing it still plays its exit.
  if (isPaletteOpen && !isPaletteMounted) setPaletteMounted(true);

  // Once the browser is idle, download and mount it closed, so the first Ctrl+K is as fast
  // as every later one. Skipped when the person asked to save data; it then loads on first open.
  useEffect(() => {
    if (prefersSavedData()) return;
    const cancelPalette = runWhenIdle(
      () => void loadCommandPalette().then(() => setPaletteMounted(true)),
      1000,
    );
    const cancelEditor = runWhenIdle(() => void loadEditor(), 2000);
    return () => {
      cancelPalette();
      cancelEditor();
    };
  }, []);

  useEffect(() => {
    loadWorkspace(WORKSPACE_ID);
    loadPages(WORKSPACE_ID);
    loadTags(WORKSPACE_ID);
    // Zustand actions are referentially stable, so it's safe to omit them
    // here — this effect is meant to run exactly once, on mount.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ToastProvider>
      <div className="flex h-dvh flex-col print:block print:h-auto">
        <a
          href="#main-content"
          className="bg-background text-foreground focus-visible:outline-ring sr-only rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          {t("nav.skipToContent")}
        </a>
        <StaleTabBanner />
        <PersistErrorBanner />
        {isFocused ? <FocusModeExit /> : <Topbar />}
        {!isFocused && <TabBar />}
        <div className="flex min-h-0 flex-1 print:block">
          {!isFocused && <Sidebar />}
          <main
            id="main-content"
            tabIndex={-1}
            className="min-w-0 flex-1 overflow-y-auto print:overflow-visible"
          >
            {/* A crash inside one page keeps the sidebar and top bar alive; moving to
                another page (a new location key) tries again by itself. */}
            <ErrorBoundary resetKeys={[location.key]} fallback={renderRecoveryScreen}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
        {isPaletteMounted && (
          <Suspense fallback={null}>
            <CommandPalette />
          </Suspense>
        )}
        <TourDialog />
        <UpdatePrompt />
        <ShortcutsDialog open={isShortcutsOpen} onClose={closeShortcuts} />
      </div>
    </ToastProvider>
  );
}
