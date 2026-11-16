import { en, type MessageKey } from "./en";

export type { MessageKey };
export type Locale = "en" | "ar";

type Messages = Record<MessageKey, string>;

/** English ships with the app and is the fallback; Arabic is its own chunk, fetched on first use. */
const loaded: Partial<Record<Locale, Messages>> = { en };
const loaders: Record<Locale, () => Promise<Messages>> = {
  en: () => Promise.resolve(en),
  ar: () => import("./ar").then((module) => module.ar),
};

const listeners = new Set<() => void>();

export function isLocaleLoaded(locale: Locale): boolean {
  return loaded[locale] !== undefined;
}

/** Resolves once `translate` can answer in `locale`. A failed load leaves the locale unloaded. */
export async function loadLocale(locale: Locale): Promise<void> {
  if (loaded[locale]) return;
  loaded[locale] = await loaders[locale]();
  listeners.forEach((listener) => listener());
}

/** For `useSyncExternalStore`: lets components re-render when a locale finishes loading. */
export function subscribeToLoadedLocales(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type MessageParams = Record<string, string | number>;

/** Falls back to English for a missing entry, and leaves an unknown `{placeholder}` visible. */
export function translate(locale: Locale, key: MessageKey, params?: MessageParams): string {
  const template = loaded[locale]?.[key] ?? en[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  );
}

/** The interface language follows the layout direction chosen in Settings. */
export function localeFromDirection(direction: "ltr" | "rtl"): Locale {
  return direction === "rtl" ? "ar" : "en";
}
