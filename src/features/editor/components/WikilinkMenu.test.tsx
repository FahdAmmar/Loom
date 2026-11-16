import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  WikilinkMenu,
  type WikilinkBlockStep,
  type WikilinkHeadingStep,
} from "@/features/editor/components/WikilinkMenu";
import type { BlockSuggestion } from "@/features/editor/wikilinkSuggestions";
import type { OutlineItem } from "@/lib/outline";
import { makePage } from "@/test/fixtures";

afterEach(cleanup);

function renderMenu(query: string) {
  const page = makePage({ title: "JavaScript", aliases: ["JS"] });
  render(
    <WikilinkMenu
      pages={[page]}
      query={query}
      activeIndex={0}
      coords={{ x: 0, y: 0 }}
      onSelect={vi.fn()}
      onHoverIndex={vi.fn()}
    />,
  );
}

describe("WikilinkMenu aliases", () => {
  it("shows the alias next to the title when the page was found by it", () => {
    renderMenu("js");

    const option = screen.getByRole("option");
    expect(option).toHaveTextContent("JavaScript");
    expect(option).toHaveTextContent("JS");
  });

  it("shows only the title when the title matched", () => {
    renderMenu("java");

    expect(screen.getByRole("option")).toHaveTextContent(/^JavaScript$/);
  });
});

const INTRO: OutlineItem = { blockId: "block-1", level: 1, text: "Intro" };
const SETUP: OutlineItem = { blockId: "block-2", level: 2, text: "Setup" };

function renderHeadingMenu(
  step: Partial<WikilinkHeadingStep> = {},
  { activeIndex = 0, onSelectHeading = vi.fn() } = {},
) {
  const page = makePage({ title: "Getting started" });
  const headings = [INTRO, SETUP];
  render(
    <WikilinkMenu
      pages={[]}
      query="Getting started#"
      activeIndex={activeIndex}
      coords={{ x: 0, y: 0 }}
      onSelect={vi.fn()}
      onHoverIndex={vi.fn()}
      headingStep={{ page, headings, matches: headings, isLoading: false, ...step }}
      onSelectHeading={onSelectHeading}
    />,
  );
  return { onSelectHeading };
}

describe("WikilinkMenu heading step", () => {
  it("lists the headings of the page and names the page", () => {
    renderHeadingMenu();

    expect(screen.getByRole("listbox")).toHaveAccessibleName("Headings in Getting started");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.getByRole("option", { name: "Heading level 1: Intro" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Heading level 2: Setup" })).toBeInTheDocument();
  });

  it("marks the active heading as selected", () => {
    renderHeadingMenu({}, { activeIndex: 1 });

    expect(screen.getByRole("option", { name: /Setup/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("option", { name: /Intro/ })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("chooses a heading on a mouse press, and keeps focus in the editor", () => {
    const { onSelectHeading } = renderHeadingMenu();

    const pressed = fireEvent.mouseDown(screen.getByRole("option", { name: /Setup/ }));

    expect(onSelectHeading).toHaveBeenCalledWith(SETUP);
    // preventDefault on mousedown is what stops the editor from losing focus
    expect(pressed).toBe(false);
  });

  it("says so while the headings are loading", () => {
    renderHeadingMenu({ headings: [], matches: [], isLoading: true });

    expect(screen.getByText("Loading headings…")).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("says so when the page has no headings", () => {
    renderHeadingMenu({ headings: [], matches: [] });

    expect(screen.getByText("No headings in this page.")).toBeInTheDocument();
  });

  it("says so when no heading matches what was typed", () => {
    renderHeadingMenu({ matches: [] });

    expect(screen.getByText("No matching heading.")).toBeInTheDocument();
  });

  it("says so when no page matches the name before the #", () => {
    renderHeadingMenu({ page: null, headings: [], matches: [] });

    expect(screen.getByText("No matching page.")).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

const MILK: BlockSuggestion = { blockId: "block-1", label: "Buy milk", type: "paragraph" };
const ARABIC: BlockSuggestion = { blockId: "block-2", label: "مرحباً بالعالم", type: "quote" };

function renderBlockMenu(
  step: Partial<WikilinkBlockStep> = {},
  { activeIndex = 0, onSelectBlock = vi.fn() } = {},
) {
  const page = makePage({ title: "Shopping" });
  render(
    <WikilinkMenu
      pages={[]}
      query="Shopping^"
      activeIndex={activeIndex}
      coords={{ x: 0, y: 0 }}
      onSelect={vi.fn()}
      onHoverIndex={vi.fn()}
      blockStep={{
        page,
        matches: [MILK, ARABIC],
        isFiltered: false,
        isLoading: false,
        ...step,
      }}
      onSelectBlock={onSelectBlock}
    />,
  );
  return { onSelectBlock };
}

describe("WikilinkMenu block step", () => {
  it("lists the blocks of the page by their first words and names the page", () => {
    renderBlockMenu();

    expect(screen.getByRole("listbox")).toHaveAccessibleName("Blocks in Shopping");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.getByRole("option", { name: "Buy milk" })).toBeInTheDocument();
  });

  it("marks the active block as selected", () => {
    renderBlockMenu({}, { activeIndex: 1 });

    expect(screen.getByRole("option", { name: "Buy milk" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    expect(screen.getByRole("option", { name: "مرحباً بالعالم" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("lets the browser pick the direction of each block's text", () => {
    renderBlockMenu();

    expect(screen.getByText("مرحباً بالعالم")).toHaveAttribute("dir", "auto");
  });

  it("hands the chosen block to the editor on press", () => {
    const { onSelectBlock } = renderBlockMenu();

    fireEvent.mouseDown(screen.getByRole("option", { name: "Buy milk" }));

    expect(onSelectBlock).toHaveBeenCalledWith(MILK);
  });

  it("says so while the blocks load", () => {
    renderBlockMenu({ matches: [], isLoading: true });

    expect(screen.getByText("Loading blocks…")).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("says when the page has no text to link to", () => {
    renderBlockMenu({ matches: [] });

    expect(screen.getByText("No blocks with text in this page.")).toBeInTheDocument();
  });

  it("says when nothing matches what was typed", () => {
    renderBlockMenu({ matches: [], isFiltered: true });

    expect(screen.getByText("No matching block.")).toBeInTheDocument();
  });

  it("says when no page matches the name", () => {
    renderBlockMenu({ page: null, matches: [] });

    expect(screen.getByText("No matching page.")).toBeInTheDocument();
  });
});
