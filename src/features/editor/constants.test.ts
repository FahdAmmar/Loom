import { describe, expect, it } from "vitest";

import { SLASH_COMMANDS } from "@/features/editor/constants";
import { filterSlashCommands } from "@/features/editor/filterSlashCommands";
import { translate, type Locale, type MessageKey } from "@/i18n";

const board = SLASH_COMMANDS.find((command) => command.type === "board");
const startersIn = (locale: Locale) => {
  const content = board?.emptyContent((key: MessageKey) => translate(locale, key));
  return (content as { columns: { title: string }[] }).columns.map((column) => column.title);
};

describe("starter content of a new block", () => {
  it("names the board columns in the interface language", () => {
    expect(startersIn("en")).toEqual(["To Do", "Doing", "Done"]);
    expect(startersIn("ar")).toEqual(["للإنجاز", "قيد التنفيذ", "منجز"]);
  });

  it("gives every column its own id", () => {
    const content = board?.emptyContent((key) => key) as { columns: { id: string }[] };
    expect(new Set(content.columns.map((column) => column.id)).size).toBe(3);
  });
});

describe("the page embed slash command", () => {
  const t = (key: MessageKey) => translate("en", key);

  it("starts with no page, because the block asks which one", () => {
    const command = SLASH_COMMANDS.find((entry) => entry.type === "pageEmbed");
    expect(command?.emptyContent(t)).toEqual({});
  });

  it("is found by its name and by the words people use for it", () => {
    for (const query of ["embed page", "transclude", "include"]) {
      const types = filterSlashCommands(SLASH_COMMANDS, query, t).map((entry) => entry.type);
      expect(types).toContain("pageEmbed");
    }
  });

  it("has a name in both languages", () => {
    expect(translate("en", "blockType.pageEmbed")).toBe("Embed page");
    expect(translate("ar", "blockType.pageEmbed")).toBe("تضمين صفحة");
  });
});
