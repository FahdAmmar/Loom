import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TocBlockView } from "./TocBlockView";
import { useEditorStore } from "@/stores/useEditorStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

const PAGE_ID = "page-1";

function heading(
  type: Block["type"],
  text: string,
  order: number,
  parent: string | null = null,
) {
  return makeBlock(
    type,
    { html: `<p>${text}</p>` },
    { pageId: PAGE_ID, order, parentBlockId: parent },
  );
}

function seed(blocks: Block[], collapsed: Record<string, boolean> = {}) {
  useEditorStore.setState({
    blocksById: Object.fromEntries(blocks.map((block) => [block.id, block])),
    collapsedToggleIds: collapsed,
  });
}

afterEach(cleanup);

beforeEach(() => {
  seed([]);
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: false }) as unknown as typeof matchMedia;
});

describe("TocBlockView", () => {
  it("lists headings of every level in reading order", () => {
    seed([
      heading("heading1", "Intro", 0),
      heading("heading2", "Setup", 1),
      heading("heading3", "Install", 2),
    ]);
    render(<TocBlockView pageId={PAGE_ID} />);
    const names = screen.getAllByRole("button").map((button) => button.textContent);
    expect(names).toEqual(["Intro", "Setup", "Install"]);
  });

  it("includes headings inside an expanded toggle and leaves out a collapsed one", () => {
    const toggle = makeBlock("toggle", { html: "<p>More</p>" }, { pageId: PAGE_ID, order: 1 });
    seed(
      [
        heading("heading1", "Top", 0),
        toggle,
        heading("heading2", "Hidden inside", 0, toggle.id),
      ],
      { [toggle.id]: true },
    );
    const { unmount } = render(<TocBlockView pageId={PAGE_ID} />);
    expect(screen.queryByRole("button", { name: "Hidden inside" })).toBeNull();
    unmount();

    seed([
      heading("heading1", "Top", 0),
      toggle,
      heading("heading2", "Shown inside", 0, toggle.id),
    ]);
    render(<TocBlockView pageId={PAGE_ID} />);
    expect(screen.getByRole("button", { name: "Shown inside" })).toBeTruthy();
  });

  it("follows heading edits without storing anything", () => {
    const first = heading("heading1", "Before", 0);
    seed([first]);
    render(<TocBlockView pageId={PAGE_ID} />);
    expect(screen.getByRole("button", { name: "Before" })).toBeTruthy();

    act(() => seed([{ ...first, content: { html: "<p>After</p>" } }]));
    expect(screen.getByRole("button", { name: "After" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Before" })).toBeNull();
  });

  it("shows an empty state when the page has no headings", () => {
    seed([makeBlock("paragraph", { html: "<p>Text</p>" }, { pageId: PAGE_ID })]);
    render(<TocBlockView pageId={PAGE_ID} />);
    expect(screen.getByText(/add headings/i)).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("ignores headings of other pages", () => {
    seed([
      heading("heading1", "Mine", 0),
      makeBlock("heading1", { html: "<p>Theirs</p>" }, { pageId: "other-page" }),
    ]);
    render(<TocBlockView pageId={PAGE_ID} />);
    expect(screen.queryByRole("button", { name: "Theirs" })).toBeNull();
  });

  it("scrolls the chosen heading into view, instantly when motion is reduced", () => {
    const target = makeBlock(
      "heading2",
      { html: "<p>Setup</p>" },
      { pageId: PAGE_ID, order: 1 },
    );
    seed([heading("heading1", "Intro", 0), target]);
    const element = document.createElement("div");
    element.dataset.blockId = target.id;
    element.scrollIntoView = vi.fn();
    document.body.append(element);
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: true }) as unknown as typeof matchMedia;

    render(<TocBlockView pageId={PAGE_ID} />);
    fireEvent.click(screen.getByRole("button", { name: "Setup" }));

    expect(element.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    element.remove();
  });

  it("has no accessibility violations, with or without headings", async () => {
    seed([heading("heading1", "Intro", 0), heading("heading2", "Setup", 1)]);
    const filled = render(<TocBlockView pageId={PAGE_ID} />);
    await expectNoA11yViolations(filled.container);
    filled.unmount();

    seed([]);
    const empty = render(<TocBlockView pageId={PAGE_ID} />);
    await expectNoA11yViolations(empty.container);
  });
});
