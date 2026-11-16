/** The product name stays untranslated, so it is also the title when a screen sets none. */
export const APP_NAME = "Loom";

const SEPARATOR = " — ";

/** `"<screen> — Loom"`, or just `"Loom"` when there is no (non-blank) screen name. */
export function formatDocumentTitle(screenTitle: string | null | undefined): string {
  const trimmed = screenTitle?.trim();
  return trimmed ? `${trimmed}${SEPARATOR}${APP_NAME}` : APP_NAME;
}
