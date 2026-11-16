import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { BoardBlockView } from "@/features/editor/components/BoardBlockView";
import { EmbedBlockView } from "@/features/editor/components/EmbedBlockView";
import { FileBlockView } from "@/features/editor/components/FileBlockView";
import { ImageBlockView } from "@/features/editor/components/ImageBlockView";
import { SlashMenu } from "@/features/editor/components/SlashMenu";
import { TableBlockView } from "@/features/editor/components/TableBlockView";
import { WikilinkMenu } from "@/features/editor/components/WikilinkMenu";
import { SLASH_COMMANDS } from "@/features/editor/constants";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { makePage } from "@/test/fixtures";

/** English UI copy that has a different Arabic translation, so seeing it in Arabic is a leak. */
const ENGLISH_ONLY_COPY = new Set(
  (Object.keys(en) as (keyof typeof en)[])
    .filter((key) => en[key] !== ar[key] && !en[key].includes("{"))
    .map((key) => en[key]),
);

/** Everything a person reads or hears in the rendered tree. */
function visibleCopy(container: HTMLElement): string[] {
  const copy: string[] = [];
  for (const element of container.querySelectorAll("*")) {
    for (const attribute of ["aria-label", "placeholder", "title", "alt"]) {
      const value = element.getAttribute(attribute);
      if (value) copy.push(value.trim());
    }
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        copy.push(node.textContent.trim());
      }
    }
  }
  return copy;
}

function renderInArabic(ui: ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

const noop = () => {};
const TABLE = {
  rows: [
    ["a", "b"],
    ["c", "d"],
  ],
};
const BOARD = [
  {
    id: "col-1",
    title: "Backlog",
    color: "gold" as const,
    cards: [{ id: "card-1", title: "" }],
  },
];

beforeEach(() => useSettingsStore.getState().setDirection("rtl"));
afterEach(() => {
  cleanup();
  useSettingsStore.getState().setDirection("ltr");
});

describe("editor blocks in Arabic", () => {
  const views: [string, () => ReactElement][] = [
    ["board", () => <BoardBlockView columns={BOARD} onChange={noop} />],
    ["table", () => <TableBlockView table={TABLE} onChange={noop} />],
    ["image form", () => <ImageBlockView url="" onChange={noop} onBackspaceEmpty={noop} />],
    [
      "image",
      () => (
        <ImageBlockView
          url="https://example.com/a.png"
          onChange={noop}
          onBackspaceEmpty={noop}
        />
      ),
    ],
    ["file form", () => <FileBlockView url="" onChange={noop} onBackspaceEmpty={noop} />],
    [
      "file",
      () => (
        <FileBlockView
          url="data:text/plain;base64,YQ=="
          onChange={noop}
          onBackspaceEmpty={noop}
        />
      ),
    ],
    ["embed form", () => <EmbedBlockView url="" onChange={noop} onBackspaceEmpty={noop} />],
    [
      "embed",
      () => (
        <EmbedBlockView
          url="https://youtu.be/dQw4w9WgXcQ"
          onChange={noop}
          onBackspaceEmpty={noop}
        />
      ),
    ],
    [
      "embed that is not a video",
      () => (
        <EmbedBlockView url="https://example.com" onChange={noop} onBackspaceEmpty={noop} />
      ),
    ],
    [
      "slash menu",
      () => (
        <SlashMenu
          commands={SLASH_COMMANDS}
          activeIndex={0}
          coords={{ x: 0, y: 0 }}
          onSelect={noop}
          onHoverIndex={noop}
        />
      ),
    ],
    [
      "empty slash menu",
      () => (
        <SlashMenu
          commands={[]}
          activeIndex={0}
          coords={{ x: 0, y: 0 }}
          onSelect={noop}
          onHoverIndex={noop}
        />
      ),
    ],
    [
      "wikilink menu",
      () => (
        <WikilinkMenu
          pages={[makePage({ title: "Ideas" })]}
          query=""
          activeIndex={0}
          coords={{ x: 0, y: 0 }}
          onSelect={noop}
          onHoverIndex={noop}
        />
      ),
    ],
    [
      "empty wikilink menu",
      () => (
        <WikilinkMenu
          pages={[]}
          query=""
          activeIndex={0}
          coords={{ x: 0, y: 0 }}
          onSelect={noop}
          onHoverIndex={noop}
        />
      ),
    ],
  ];

  it.each(views)("%s shows no English interface text", (_name, view) => {
    const { container } = renderInArabic(view());
    const leaks = visibleCopy(container).filter((text) => ENGLISH_ONLY_COPY.has(text));
    expect(leaks).toEqual([]);
  });

  it("names the table toolbar, cells and column handles in Arabic", () => {
    renderInArabic(<TableBlockView table={TABLE} onChange={noop} />);
    expect(screen.getByRole("toolbar", { name: ar["table.tools"] })).toBeTruthy();
    expect(screen.getByLabelText("الصف 1، العمود 2")).toBeTruthy();
    // Every row has its own handle for the column.
    expect(screen.getAllByLabelText(/تغيير عرض العمود 2/)).toHaveLength(2);
    expect(screen.getByRole("button", { name: ar["table.addRow"] })).toBeTruthy();
  });

  it("flips the arrows that point along the row, and only those", () => {
    renderInArabic(<TableBlockView table={TABLE} onChange={noop} />);
    const icon = (key: "table.insertColumnLeft" | "table.deleteRow") =>
      screen.getByRole("button", { name: ar[key] }).querySelector("svg");
    expect(icon("table.insertColumnLeft")?.getAttribute("class")).toContain("rtl:-scale-x-100");
    expect(icon("table.deleteRow")?.getAttribute("class")).not.toContain("rtl:-scale-x-100");
  });

  it("creates a new board column with a title in the interface language", () => {
    const changes: { columns: { title: string }[] }[] = [];
    renderInArabic(<BoardBlockView columns={BOARD} onChange={(next) => changes.push(next)} />);
    fireEvent.click(screen.getByRole("button", { name: ar["board.addColumn"] }));
    expect(changes[0]?.columns.at(-1)?.title).toBe(ar["board.newColumn"]);
  });

  it("fills {placeholders} in the board labels", () => {
    renderInArabic(<BoardBlockView columns={BOARD} onChange={noop} />);
    expect(screen.getByRole("button", { name: "اسحب عمود Backlog" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "إضافة بطاقة إلى Backlog" })).toBeTruthy();
    // An untitled card falls back to a word, not to an empty name.
    expect(screen.getByRole("button", { name: "اسحب البطاقة" })).toBeTruthy();
  });
});
