const ALLOWED_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/**
 * Turns what someone typed into a link field into a safe href, or `null`
 * if it isn't one. A bare "example.com" gets `https://`; anything with
 * another scheme (`javascript:`, `data:`, ...) is rejected outright — the
 * value ends up in an `<a href>` inside stored HTML, so this is the one
 * place that decides what's allowed there.
 */
export function normalizeLinkUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  try {
    const url = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    return ALLOWED_LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** A stored address longer than this is refused: it is never a real page and would bloat every backup. */
export const MAX_WEB_URL_LENGTH = 2048;

/**
 * Like `normalizeLinkUrl`, but for a URL property: only `http:` and `https:` (no `mailto:`) and a
 * bounded length. Returns the address to store, or `null` if it is not acceptable.
 */
export function normalizeWebUrl(input: string): string | null {
  const href = normalizeLinkUrl(input);
  if (href === null || href.length > MAX_WEB_URL_LENGTH) return null;
  return /^https?:/i.test(href) ? href : null;
}

/**
 * The part of a stored address worth showing in a cell: the host without a leading `www.`. An
 * internationalised domain stays in its ASCII (punycode) form, which is also the form that makes
 * look-alike domains visible. Anything that does not parse is returned unchanged.
 */
export function getUrlHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./i, "") || href;
  } catch {
    return href;
  }
}
