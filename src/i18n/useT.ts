import { useCallback, useSyncExternalStore } from "react";

import {
  isLocaleLoaded,
  localeFromDirection,
  subscribeToLoadedLocales,
  translate,
  type MessageKey,
  type MessageParams,
} from "@/i18n";
import { useSettingsStore } from "@/stores/useSettingsStore";

/** `t("key", { name })` in the current interface language; re-renders when it changes. */
export function useT() {
  const locale = useSettingsStore((s) => localeFromDirection(s.direction));
  // A language that is still downloading reads as English, then swaps in when it arrives.
  const isReady = useSyncExternalStore(subscribeToLoadedLocales, () => isLocaleLoaded(locale));
  const activeLocale = isReady ? locale : "en";
  return useCallback(
    (key: MessageKey, params?: MessageParams) => translate(activeLocale, key, params),
    [activeLocale],
  );
}
