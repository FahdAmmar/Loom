/** Between a page title and a heading inside a link chip. `›` is mirrored by the browser in RTL text. */
const HEADING_SEPARATOR = " › ";

/** What a wikilink chip shows: the page, and the heading it points at when there is one. */
export function pageLinkLabel(title: string, heading?: string | null): string {
  return heading ? `↗ ${title}${HEADING_SEPARATOR}${heading}` : `↗ ${title}`;
}

/** The inverse of `pageLinkLabel`: the page title in a chip's text. */
export function pageLinkTitleOf(label: string, heading?: string | null): string {
  const text = label.replace(/^↗\s*/, "");
  const suffix = heading ? `${HEADING_SEPARATOR}${heading}` : "";
  return suffix && text.endsWith(suffix) ? text.slice(0, -suffix.length) : text;
}

export interface WikilinkQuery {
  title: string;
  /** What follows the first `#`, or `null` when the text has none. */
  heading: string | null;
  /** What follows the first `^`, or `null` when the text has none. */
  block: string | null;
}

/**
 * Splits what was typed after `[[` at the first `#` or `^`, whichever comes first: `Page#Intro`
 * is the page `Page` and the heading text `Intro`, `Page^wor` the page and the block text `wor`.
 * Text that starts with the separator has no page name, so it stays a page query.
 */
export function splitWikilinkQuery(query: string): WikilinkQuery {
  const separatorIndex = query.search(/[#^]/);
  if (separatorIndex <= 0 || query.slice(0, separatorIndex).trim() === "") {
    return { title: query, heading: null, block: null };
  }
  const title = query.slice(0, separatorIndex);
  const rest = query.slice(separatorIndex + 1);
  return query[separatorIndex] === "#"
    ? { title, heading: rest, block: null }
    : { title, heading: null, block: rest };
}

/**
 * Reads `Title^blockId` as written by the Markdown export. A block id has no spaces and no `^`,
 * so the last `^` is the separator, which keeps a title such as `C^2` whole.
 */
export function splitBlockLinkTarget(text: string): { title: string; blockId: string } | null {
  const match = /^(.*\S.*)\^([^\s^]+)$/.exec(text);
  return match ? { title: match[1], blockId: match[2] } : null;
}
