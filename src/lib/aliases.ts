import { normalizeForSearch } from "@/lib/normalizeText";

export const MAX_ALIASES = 10;
export const MAX_ALIAS_LENGTH = 80;

export type AliasErrorCode = "empty" | "too-long" | "duplicate" | "limit";

/** Thrown for an alias list that cannot be saved; the UI maps `code` to a message. */
export class AliasError extends Error {
  readonly code: AliasErrorCode;

  constructor(code: AliasErrorCode) {
    super(`Invalid alias: ${code}`);
    this.name = "AliasError";
    this.code = code;
  }
}

/** Folded like search text, so "JS", "js" and "Jś" count as the same alias. */
function foldedKey(text: string): string {
  return normalizeForSearch(text.trim());
}

/**
 * Cleans a page's alias list or throws an `AliasError`. Each alias is trimmed
 * and its inner spaces collapsed; it may not be empty, may not repeat the page
 * title or an earlier alias, and the list has a size cap.
 */
export function normalizeAliases(input: readonly string[], title: string): string[] {
  const seen = new Set([foldedKey(title)]);
  const aliases: string[] = [];

  for (const raw of input) {
    const alias = raw.trim().replace(/\s+/g, " ");
    const key = foldedKey(alias);
    if (!key) throw new AliasError("empty");
    if (alias.length > MAX_ALIAS_LENGTH) throw new AliasError("too-long");
    if (seen.has(key)) throw new AliasError("duplicate");
    seen.add(key);
    aliases.push(alias);
  }

  if (aliases.length > MAX_ALIASES) throw new AliasError("limit");
  return aliases;
}

/** True when the folded query is inside the page title or one of its aliases. */
export function matchesTitleOrAlias(
  page: { title: string; aliases?: readonly string[] },
  query: string,
): boolean {
  const needle = foldedKey(query);
  if (foldedKey(page.title).includes(needle)) return true;
  return (page.aliases ?? []).some((alias) => foldedKey(alias).includes(needle));
}

/**
 * The alias to show next to a suggestion. Only set when the query reached the
 * page through an alias; a title match needs no explanation.
 */
export function aliasMatchedBy(
  page: { title: string; aliases?: readonly string[] },
  query: string,
): string | undefined {
  const needle = foldedKey(query);
  if (!needle || foldedKey(page.title).includes(needle)) return undefined;
  return page.aliases?.find((alias) => foldedKey(alias).includes(needle));
}
