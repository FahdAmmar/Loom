import { useCallback } from "react";
import { useNavigate } from "react-router";

import { TABS_HOME_PATH } from "@/hooks/useTabsSync";
import { adjacentTab } from "@/lib/tabs";
import { useTabsStore } from "@/stores/useTabsStore";

/** Everything that shows, opens or closes a tab. Showing a tab is a navigation. */
export function useTabActions() {
  const navigate = useNavigate();

  const show = useCallback(
    (path: string) => navigate(path, { viewTransition: true }),
    [navigate],
  );

  const activate = useCallback(
    (id: string) => {
      const tab = useTabsStore.getState().tabs.find((candidate) => candidate.id === id);
      if (tab) show(tab.path);
    },
    [show],
  );

  /** Shows the tab `delta` steps away, wrapping around. */
  const cycle = useCallback(
    (delta: 1 | -1) => {
      const target = adjacentTab(useTabsStore.getState(), delta);
      if (target) show(target.path);
    },
    [show],
  );

  const close = useCallback(
    (id: string) => {
      const result = useTabsStore.getState().closeTab(id);
      if (result.wasActive) show(result.neighborPath ?? TABS_HOME_PATH);
    },
    [show],
  );

  /** Opens a tab for the route; unless `background`, it is shown straight away. */
  const open = useCallback(
    (path: string, options: { background: boolean }) => {
      useTabsStore.getState().openTab(path);
      if (!options.background) show(path);
    },
    [show],
  );

  return { activate, cycle, close, open };
}
