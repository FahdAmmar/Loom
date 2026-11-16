import { describe, expect, it } from "vitest";

import { SLASH_COMMANDS } from "@/features/editor/constants";
import { filterSlashCommands } from "@/features/editor/filterSlashCommands";
import { translate, type Locale, type MessageKey } from "@/i18n";

const labelIn = (locale: Locale) => (key: MessageKey) => translate(locale, key);
const types = (locale: Locale, query: string) =>
  filterSlashCommands(SLASH_COMMANDS, query, labelIn(locale)).map((command) => command.type);

describe("filterSlashCommands", () => {
  it("returns every command for an empty or blank query", () => {
    expect(types("en", "")).toHaveLength(SLASH_COMMANDS.length);
    expect(types("ar", "   ")).toHaveLength(SLASH_COMMANDS.length);
  });

  it("matches the English name and the English keywords", () => {
    expect(types("en", "head")).toEqual(["heading1", "heading2", "heading3"]);
    expect(types("en", "KANBAN")).toEqual(["board"]);
  });

  it("matches the Arabic name in the Arabic interface", () => {
    expect(types("ar", "عنوان")).toEqual(["heading1", "heading2", "heading3"]);
    expect(types("ar", "جدول")).toContain("table");
  });

  it("ignores Arabic diacritics and alef variants the way search does", () => {
    expect(types("ar", "جَدول")).toContain("table");
    expect(types("ar", "اقتباس")).toEqual(["quote"]);
    expect(types("ar", "ٱقتباس")).toEqual(["quote"]);
  });

  it("keeps the English keywords working in the Arabic interface", () => {
    expect(types("ar", "h1")).toEqual(["heading1"]);
    expect(types("ar", "todo")).toEqual(["checklist", "board"]);
  });

  it("returns nothing when no name or keyword matches", () => {
    expect(types("ar", "zzzz")).toEqual([]);
  });

  it("gives every command a label in both languages", () => {
    for (const command of SLASH_COMMANDS) {
      expect(translate("en", command.labelKey), command.type).not.toBe(command.labelKey);
      expect(translate("ar", command.labelKey), command.type).not.toBe(command.labelKey);
    }
  });
});
