import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as blocksApi from "@/api/blocks";
import { SplitPane } from "@/features/pages/components/SplitPane";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useSplitViewStore } from "@/stores/useSplitViewStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makeBlock, makePage } from "@/test/fixtures";

const page = makePage({ id: "b", title: "Reference notes" });

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

function renderPane() {
  return render(
    <MemoryRouter initialEntries={["/w/default/p/a"]}>
      <SplitPane page={page} mainPageId="a" />
      <Where />
    </MemoryRouter>,
  );
}

function stubBlocks(blocks: ReturnType<typeof makeBlock>[]) {
  return vi.spyOn(blocksApi, "listBlocks").mockResolvedValue(blocks);
}

beforeEach(() => {
  localStorage.clear();
  useSplitViewStore.setState({ pageId: "b" });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useSettingsStore.getState().setDirection("ltr");
});

describe("SplitPane", () => {
  it("shows the other page's title and text, and says it is read-only", async () => {
    stubBlocks([
      makeBlock("heading2", { html: "<p>Plan</p>" }, { pageId: "b", order: 0 }),
      makeBlock(
        "paragraph",
        { html: "<p>Ship the <strong>tabs</strong></p>" },
        { pageId: "b", order: 1 },
      ),
    ]);
    renderPane();

    expect(
      await screen.findByRole("heading", { name: "Reference notes", level: 1 }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { name: "Plan", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("tabs").tagName).toBe("STRONG");
    expect(screen.getByText("Read-only")).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Split view: Reference notes" }),
    ).toBeInTheDocument();
  });

  it("has nothing in it that can be edited", async () => {
    stubBlocks([makeBlock("paragraph", { html: "<p>Text</p>" }, { pageId: "b" })]);
    const { container } = renderPane();
    await screen.findByText("Text");

    expect(container.querySelector("[contenteditable], textarea, input")).toBeNull();
  });

  it("is waiting quietly, with the page's name, while the text loads", () => {
    stubBlocks([]);
    renderPane();

    expect(screen.getByRole("status", { name: "Reference notes" })).toBeInTheDocument();
  });

  it("says so when the page has no blocks", async () => {
    stubBlocks([]);
    renderPane();

    expect(await screen.findByText("This page is empty.")).toBeInTheDocument();
  });

  it("says so, without details, when the text cannot be loaded", async () => {
    vi.spyOn(blocksApi, "listBlocks").mockRejectedValue(new Error("db exploded at 0x1"));
    renderPane();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load this page.");
    expect(alert).not.toHaveTextContent("exploded");
  });

  it("never runs markup that came with the page", async () => {
    stubBlocks([
      makeBlock(
        "paragraph",
        { html: '<p>safe</p><img src="x" onerror="window.pageRanScript = true">' },
        { pageId: "b" },
      ),
    ]);
    const { container } = renderPane();
    await screen.findByText("safe");

    expect(container.querySelector("[onerror]")).toBeNull();
    expect((window as unknown as { pageRanScript?: boolean }).pageRanScript).toBeUndefined();
  });

  it("swaps the two pages on 'Open here'", async () => {
    stubBlocks([]);
    renderPane();

    fireEvent.click(await screen.findByRole("button", { name: "Open here" }));

    expect(screen.getByTestId("where")).toHaveTextContent("/w/default/p/b");
    expect(useSplitViewStore.getState().pageId).toBe("a");
  });

  it("closes the second pane", async () => {
    stubBlocks([]);
    renderPane();

    fireEvent.click(await screen.findByRole("button", { name: "Close split view" }));

    expect(useSplitViewStore.getState().pageId).toBeNull();
  });

  it("names its controls in Arabic", async () => {
    useSettingsStore.getState().setDirection("rtl");
    stubBlocks([]);
    renderPane();

    expect(await screen.findByRole("button", { name: "فتح هنا" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "إغلاق العرض المقسوم" })).toBeInTheDocument();
    expect(screen.getByText("للقراءة فقط")).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    stubBlocks([makeBlock("paragraph", { html: "<p>Text</p>" }, { pageId: "b" })]);
    const { container } = renderPane();
    await screen.findByText("Text");

    await expectNoA11yViolations(container);
  });
});
