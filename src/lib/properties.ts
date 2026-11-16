import type { MessageKey } from "@/i18n";
import { readRelationIds } from "@/lib/relations";
import { getUrlHost } from "@/lib/url";
import type { PageProperty, PagePropertyType } from "@/types/entities";

/** The types a property can have, with the dictionary key of each label. */
export const PROPERTY_TYPE_OPTIONS: { value: PagePropertyType; label: MessageKey }[] = [
  { value: "text", label: "propertyType.text" },
  { value: "number", label: "propertyType.number" },
  { value: "date", label: "propertyType.date" },
  { value: "select", label: "propertyType.select" },
  { value: "multiSelect", label: "propertyType.multiSelect" },
  { value: "url", label: "propertyType.url" },
  { value: "relation", label: "propertyType.relation" },
  { value: "checkbox", label: "propertyType.checkbox" },
];

/** Whether a property of this type has a list of choices of its own that the person can edit. */
export function hasChoices(type: PagePropertyType): boolean {
  return type === "select" || type === "multiSelect";
}

/** What a select property offers when it has no options of its own. */
export const SELECT_PRESET_OPTIONS = ["Not started", "In progress", "Published", "Archived"];

export const MAX_OPTIONS = 20;
const MAX_OPTION_LENGTH = 40;

/**
 * Turns a comma-separated string ("Low, Medium, High"; the Arabic comma works too) into a clean option
 * list: trimmed, empties dropped, duplicates removed (case-insensitively,
 * first spelling wins), and capped so one property can't grow an unusable
 * dropdown.
 */
export function parseOptionList(input: string): string[] {
  const seen = new Set<string>();
  const options: string[] = [];
  for (const raw of input.split(/[,،]/)) {
    const option = raw.trim().replace(/\s+/g, " ").slice(0, MAX_OPTION_LENGTH).trim();
    const key = option.toLowerCase();
    if (!option || seen.has(key)) continue;
    seen.add(key);
    options.push(option);
    if (options.length === MAX_OPTIONS) break;
  }
  return options;
}

/**
 * The choices to show for a select property. If its current value isn't
 * among them (the options were edited after that value was picked), it's
 * kept as an extra entry rather than silently vanishing from the dropdown.
 */
export function getSelectOptions(property: Pick<PageProperty, "options" | "value">): string[] {
  const base = property.options?.length ? property.options : SELECT_PRESET_OPTIONS;
  const current = property.value;
  return typeof current === "string" && current && !base.includes(current)
    ? [...base, current]
    : base;
}

/** What a multi-select offers: its own choices, or the shared preset when it has none (as a select does). */
export function getMultiSelectOptions(property: Pick<PageProperty, "options">): string[] {
  return property.options?.length ? property.options : SELECT_PRESET_OPTIONS;
}

/**
 * The chosen options of a multi-select as a clean list: only values that are still among the
 * property's `options`, each once, in the order the options are listed. A choice that was removed
 * from the options disappears here instead of showing as a dangling chip; nothing is rewritten in
 * storage until the next save.
 */
export function normalizeMultiValue(value: PageProperty["value"], options: string[]): string[] {
  if (!Array.isArray(value)) return [];
  const chosen = new Set(value);
  return options.filter((option) => chosen.has(option));
}

/** The value to save after switching one option on or off, in the options' order; `null` when nothing is left. */
export function toggleMultiValue(
  value: PageProperty["value"],
  option: string,
  options: string[],
): string[] | null {
  const chosen = new Set(normalizeMultiValue(value, options));
  if (chosen.has(option)) chosen.delete(option);
  else chosen.add(option);
  const next = options.filter((candidate) => chosen.has(candidate));
  return next.length > 0 ? next : null;
}

/** Whether a stored value counts as "nothing here" in filters, summaries and sorting. */
export function isEmptyPropertyValue(value: PageProperty["value"] | undefined): boolean {
  return value == null || value === "" || (Array.isArray(value) && value.length === 0);
}

/**
 * A value written out as plain text for a card or a group heading, or `null` when there is nothing to
 * show. A multi-select lists its choices, a URL shows its host, a relation lists the titles of the
 * pages `titleOf` can name (it says nothing without it), a checkbox is not handled here.
 */
export function formatPropertyValue(
  property: Pick<PageProperty, "type" | "value" | "options">,
  titleOf?: (pageId: string) => string | null,
): string | null {
  const { value } = property;
  if (property.type === "relation") {
    if (!titleOf) return null;
    const titles = readRelationIds(value).flatMap((id) => titleOf(id) ?? []);
    return titles.length > 0 ? titles.join(", ") : null;
  }
  if (property.type === "multiSelect") {
    const chosen = normalizeMultiValue(value, getMultiSelectOptions(property));
    return chosen.length > 0 ? chosen.join(", ") : null;
  }
  if (isEmptyPropertyValue(value) || typeof value === "boolean") return null;
  if (property.type === "url" && typeof value === "string") return getUrlHost(value);
  return String(value);
}
