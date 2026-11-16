import type { SlashCommandDef } from "@/features/editor/constants";
import type { MessageKey } from "@/i18n";
import { normalizeForSearch } from "@/lib/normalizeText";

/**
 * The visible name is matched in the interface language, so typing `/جدول` finds the table block.
 * The English `keywords` stay as aliases, so `/h1` and `/todo` keep working in Arabic too.
 */
export function filterSlashCommands(
  commands: SlashCommandDef[],
  query: string,
  label: (key: MessageKey) => string,
): SlashCommandDef[] {
  const q = normalizeForSearch(query.trim());
  if (!q) return commands;
  return commands.filter(
    (command) =>
      normalizeForSearch(label(command.labelKey)).includes(q) ||
      command.keywords.some((keyword) => keyword.includes(q)),
  );
}
