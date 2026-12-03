import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

import { WORKSPACE_ID } from "@/lib/workspace";
import { usePageStore } from "@/stores/usePageStore";
import { useTabsStore } from "@/stores/useTabsStore";

export const TABS_HOME_PATH = `/w/${WORKSPACE_ID}`;

/**
 * Keeps the tabs in line with the URL and with which pages still exist. Mounted once, in the app
 * shell. The URL stays the source of truth: this only reads it, and navigates only when the page on
 * screen was deleted together with its tab.
 */
export function useTabsSync() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const pagesById = usePageStore((s) => s.pagesById);
  const hasLoaded = usePageStore((s) => s.hasLoaded);
  const reconcile = useTabsStore((s) => s.reconcile);

  useEffect(() => {
    const redirectTo = reconcile({
      pathname,
      isLivePage: hasLoaded ? (pageId) => pageId in pagesById : null,
      homePath: TABS_HOME_PATH,
    });
    if (redirectTo) navigate(redirectTo, { replace: true });
  }, [pathname, pagesById, hasLoaded, reconcile, navigate]);
}
