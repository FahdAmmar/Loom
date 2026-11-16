import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as blocksApi from "@/api/blocks";
import { PageEmbedBlockView } from "@/features/editor/components/PageEmbedBlockView";
import { usePageStore } from "@/stores/usePageStore";
import { useTabsStore } from "@/stores/useTabsStore";
import * as tableModule from "@/lib/table";
import { expectNoA11yViolations } from "@/test/axe";
import { makeBlock, makePage } from "@/test/fixtures";
import type { Block } from "@/types/entities";

vi.mock("@/api/blocks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/blocks")>()),
  listBlocks: vi.fn(),
}));

vi.mock("@/lib/table", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/table")>();
  return { ...original, readTableContent: vi.fn(original.readTableContent) };
});

const listBlocks = vi.mocked(blocksApi.listBlocks);
const readTableContent = vi.mocked(tableModule.readTableContent);

const HOST = makePage({ id: "page-host", title: "Host" });
const SOURCE = makePage({ id: "page-source", title: "Welcome to Loom" });
const OTHER = makePage({ id: "page-other", title: "Other notes" });

function text(type: Block["type"], html: string, order: number, pageId = SOURCE.id): Block {
  return makeBlock(type, { html: `<p>${html}</p>` }, { pageId, order });
}

function seedPages(...pages: ReturnType<typeof makePage>[]) {
  usePageStore.setState({
    pagesById: Object.fromEntries(pages.map((page) => [page.id, page])),
    isLoading: false,
  });
}

function seedBlocks(blocksByPage: Record<string, Block[]>) {
  listBlocks.mockImplementation((pageId: string) =>
    Promise.resolve(blocksByPage[pageId] ?? []),
  );
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function renderEmbed(
  content: Block["content"],
  props: { ancestors?: string[]; onChange?: () => void; onBackspaceEmpty?: () => void } = {},
) {
  return render(
    <MemoryRouter>
      <PageEmbedBlockView
        content={content}
        ancestors={props.ancestors ?? [HOST.id]}
        onChange={props.onChange}
        onBackspaceEmpty={props.onBackspaceEmpty}
      />
      <LocationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  listBlocks.mockReset();
  seedPages(HOST, SOURCE, OTHER);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PageEmbedBlockView: showing the page", () => {
  it("shows the source page's title and its blocks", async () => {
    seedBlocks({
      [SOURCE.id]: [
        text("heading1", "Getting started", 0),
        text("paragraph", "Hello <strong>world</strong>", 1),
        text("bulletList", "First", 2),
        text("bulletList", "Second", 3),
        makeBlock("code", { code: "const x = 1;" }, { pageId: SOURCE.id, order: 4 }),
      ],
    });
    renderEmbed({ pageId: SOURCE.id });

    expect(await screen.findByText("Getting started")).toBeInTheDocument();
    expect(
      screen.getByRole("article", { name: "Embedded page: Welcome to Loom" }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Getting started");
    expect(screen.getByText("world").tagName).toBe("STRONG");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("const x = 1;")).toBeInTheDocument();
  });

  it("shows only the chosen heading section, and names the heading in the header", async () => {
    const intro = text("heading2", "Intro", 0);
    const setup = text("heading2", "Setup", 2);
    seedBlocks({
      [SOURCE.id]: [
        intro,
        text("paragraph", "About intro", 1),
        setup,
        text("paragraph", "About setup", 3),
      ],
    });
    renderEmbed({ pageId: SOURCE.id, headingBlockId: setup.id });

    expect(await screen.findByText("About setup")).toBeInTheDocument();
    expect(screen.queryByText("About intro")).not.toBeInTheDocument();
    expect(screen.getAllByText("Setup").length).toBeGreaterThan(0);
  });

  it("says the heading is gone when its block no longer exists", async () => {
    seedBlocks({ [SOURCE.id]: [text("paragraph", "Body", 0)] });
    renderEmbed({ pageId: SOURCE.id, headingBlockId: "block-deleted" });

    expect(await screen.findByText("Heading not found")).toBeInTheDocument();
    expect(screen.queryByText("Body")).not.toBeInTheDocument();
  });

  it("says so when the page has nothing in it", async () => {
    seedBlocks({ [SOURCE.id]: [] });
    renderEmbed({ pageId: SOURCE.id });

    expect(await screen.findByText("This page is empty.")).toBeInTheDocument();
  });

  it("draws a checklist with read-only checkboxes", async () => {
    seedBlocks({
      [SOURCE.id]: [
        makeBlock(
          "checklist",
          { html: "<p>Done</p>", checked: true },
          { pageId: SOURCE.id, order: 0 },
        ),
        makeBlock(
          "checklist",
          { html: "<p>Todo</p>", checked: false },
          { pageId: SOURCE.id, order: 1 },
        ),
      ],
    });
    renderEmbed({ pageId: SOURCE.id });

    const done = await screen.findByRole("checkbox", { name: "Done" });
    expect(done).toBeChecked();
    expect(done).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Todo" })).not.toBeChecked();
  });

  it("draws a table and says that images are shown only on the original page", async () => {
    seedBlocks({
      [SOURCE.id]: [
        makeBlock(
          "table",
          {
            rows: [
              ["A", "B"],
              ["C", "D"],
            ],
          },
          { pageId: SOURCE.id, order: 0 },
        ),
        makeBlock(
          "image",
          { url: "https://example.com/a.png" },
          { pageId: SOURCE.id, order: 1 },
        ),
      ],
    });
    const { container } = renderEmbed({ pageId: SOURCE.id });

    expect(await screen.findByText("D")).toBeInTheDocument();
    expect(screen.getByText("Image: shown on the original page only.")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("does not mark embedded blocks with data-block-id, which the scroll code looks up", async () => {
    seedBlocks({ [SOURCE.id]: [text("paragraph", "Body", 0), text("heading1", "Title", 1)] });
    const { container } = renderEmbed({ pageId: SOURCE.id });

    await screen.findByText("Body");
    expect(container.querySelector("[data-block-id]")).toBeNull();
  });

  it("has no accessibility violations", async () => {
    seedBlocks({ [SOURCE.id]: [text("heading2", "Title", 0), text("paragraph", "Body", 1)] });
    const { container } = renderEmbed({ pageId: SOURCE.id });

    await screen.findByText("Body");
    await expectNoA11yViolations(container);
  });
});

describe("PageEmbedBlockView: safety", () => {
  it("drops scripts and event handlers from the embedded text", async () => {
    seedBlocks({
      [SOURCE.id]: [
        makeBlock(
          "paragraph",
          { html: '<p>Safe<img src="x" onerror="alert(1)"><script>alert(2)</script></p>' },
          { pageId: SOURCE.id, order: 0 },
        ),
      ],
    });
    const { container } = renderEmbed({ pageId: SOURCE.id });

    await screen.findByText("Safe");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();
  });

  it("never draws a page inside itself", () => {
    renderEmbed({ pageId: HOST.id });

    expect(screen.getByText("Cannot embed a page inside itself")).toBeInTheDocument();
    expect(listBlocks).not.toHaveBeenCalled();
  });

  it("stops A embeds B embeds A at the second A, without hanging", async () => {
    seedBlocks({
      [SOURCE.id]: [
        text("paragraph", "Inside B", 0),
        makeBlock("pageEmbed", { pageId: HOST.id }, { pageId: SOURCE.id, order: 1 }),
      ],
    });
    renderEmbed({ pageId: SOURCE.id });

    expect(await screen.findByText("Inside B")).toBeInTheDocument();
    expect(screen.getByText("Cannot embed a page inside itself")).toBeInTheDocument();
    expect(listBlocks).toHaveBeenCalledTimes(1);
  });

  it("gives a link instead of a third level of embeds", async () => {
    const third = makePage({ id: "page-third", title: "Third" });
    const fourth = makePage({ id: "page-fourth", title: "Fourth" });
    seedPages(HOST, SOURCE, OTHER, third, fourth);
    seedBlocks({
      [SOURCE.id]: [makeBlock("pageEmbed", { pageId: OTHER.id }, { pageId: SOURCE.id })],
      [OTHER.id]: [makeBlock("pageEmbed", { pageId: third.id }, { pageId: OTHER.id })],
      [third.id]: [makeBlock("pageEmbed", { pageId: fourth.id }, { pageId: third.id })],
    });
    renderEmbed({ pageId: SOURCE.id });

    expect(await screen.findByText(/Embeds stop two levels deep/)).toBeInTheDocument();
    expect(listBlocks).toHaveBeenCalledWith(SOURCE.id);
    expect(listBlocks).toHaveBeenCalledWith(OTHER.id);
    expect(listBlocks).not.toHaveBeenCalledWith(third.id);
  });

  it("shows no content for a page that is in the trash or deleted", () => {
    seedPages(HOST);
    renderEmbed({ pageId: SOURCE.id });

    expect(screen.getByText("This page is not available")).toBeInTheDocument();
    expect(listBlocks).not.toHaveBeenCalled();
  });

  it("shows the page again once it is restored", async () => {
    seedPages(HOST);
    seedBlocks({ [SOURCE.id]: [text("paragraph", "Back again", 0)] });
    renderEmbed({ pageId: SOURCE.id });
    expect(screen.getByText("This page is not available")).toBeInTheDocument();

    act(() => seedPages(HOST, SOURCE));

    expect(await screen.findByText("Back again")).toBeInTheDocument();
  });

  it("waits with a skeleton, not a false 'not available', while pages are loading", () => {
    usePageStore.setState({ pagesById: {}, isLoading: true });
    renderEmbed({ pageId: SOURCE.id });

    expect(screen.getByText("Loading embedded page…")).toBeInTheDocument();
    expect(screen.queryByText("This page is not available")).not.toBeInTheDocument();
  });

  it("treats a nested embed with no page as unavailable rather than asking to choose", () => {
    renderEmbed({}, { ancestors: [HOST.id, SOURCE.id] });

    expect(screen.getByText("This page is not available")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Choose a page to embed")).not.toBeInTheDocument();
  });
});

describe("PageEmbedBlockView: opening the source", () => {
  it("opens the page from the Open button", async () => {
    seedBlocks({ [SOURCE.id]: [text("paragraph", "Body", 0)] });
    renderEmbed({ pageId: SOURCE.id });
    await screen.findByText("Body");

    fireEvent.click(screen.getByRole("button", { name: "Open Welcome to Loom" }));

    expect(screen.getByTestId("location")).toHaveTextContent(`/w/default/p/${SOURCE.id}`);
  });

  it("opens the page at the heading for a heading embed", async () => {
    const heading = text("heading1", "Setup", 0);
    seedBlocks({ [SOURCE.id]: [heading] });
    renderEmbed({ pageId: SOURCE.id, headingBlockId: heading.id });
    await screen.findByRole("heading", { level: 1 });

    fireEvent.click(screen.getByRole("button", { name: "Open Welcome to Loom" }));

    expect(screen.getByTestId("location")).toHaveTextContent(
      `/w/default/p/${SOURCE.id}?block=${heading.id}`,
    );
  });

  it("follows a link chip inside the embedded text", async () => {
    const chip = `<span data-page-link="" data-page-id="${OTHER.id}" class="page-link-chip">↗ Other notes</span>`;
    seedBlocks({
      [SOURCE.id]: [
        makeBlock("paragraph", { html: `<p>See ${chip}</p>` }, { pageId: SOURCE.id }),
      ],
    });
    renderEmbed({ pageId: SOURCE.id });

    fireEvent.click(await screen.findByText("↗ Other notes"));

    expect(screen.getByTestId("location")).toHaveTextContent(`/w/default/p/${OTHER.id}`);
  });

  it("marks a chip whose block is gone, like the rest of the editor does", async () => {
    const chip = `<span data-page-link="" data-page-id="${SOURCE.id}" data-target-block="block-gone" data-block-link="" class="page-link-chip">↗ Welcome to Loom</span>`;
    seedBlocks({
      [SOURCE.id]: [makeBlock("paragraph", { html: `<p>${chip}</p>` }, { pageId: SOURCE.id })],
    });
    const { container } = renderEmbed({ pageId: SOURCE.id });

    await screen.findByText("↗ Welcome to Loom");
    expect(container.querySelector(".page-link-chip--missing")).not.toBeNull();
  });
});

describe("PageEmbedBlockView: long pages", () => {
  it("clips a long page behind Show more and opens it with Show less", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(2000);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(384);
    seedBlocks({ [SOURCE.id]: [text("paragraph", "Long", 0)] });
    renderEmbed({ pageId: SOURCE.id });

    const more = await screen.findByRole("button", { name: "Show more" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("offers no Show more for a short page", async () => {
    seedBlocks({ [SOURCE.id]: [text("paragraph", "Short", 0)] });
    renderEmbed({ pageId: SOURCE.id });

    await screen.findByText("Short");
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });
});

describe("PageEmbedBlockView: choosing a page", () => {
  it("lists other pages but not the page being edited", () => {
    renderEmbed({}, { onChange: vi.fn() });

    expect(screen.getByRole("button", { name: "Welcome to Loom" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Other notes" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Host" })).not.toBeInTheDocument();
  });

  it("filters pages as the reader types, and says when none match", () => {
    renderEmbed({}, { onChange: vi.fn() });
    const search = screen.getByRole("textbox", { name: "Search pages" });

    fireEvent.change(search, { target: { value: "welc" } });
    expect(screen.getByRole("button", { name: "Welcome to Loom" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Other notes" })).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: "zzzz" } });
    expect(screen.getByText("No matching page.")).toBeInTheDocument();
  });

  it("embeds the whole page when chosen with 'Whole page'", async () => {
    const onChange = vi.fn();
    seedBlocks({ [SOURCE.id]: [text("heading2", "Intro", 0)] });
    renderEmbed({}, { onChange });

    fireEvent.click(screen.getByRole("button", { name: "Welcome to Loom" }));
    fireEvent.click(await screen.findByRole("button", { name: "Whole page" }));

    expect(onChange).toHaveBeenCalledWith({ pageId: SOURCE.id });
  });

  it("embeds one heading section when a heading is chosen", async () => {
    const onChange = vi.fn();
    const heading = text("heading2", "Intro", 0);
    seedBlocks({ [SOURCE.id]: [heading] });
    renderEmbed({}, { onChange });

    fireEvent.click(screen.getByRole("button", { name: "Welcome to Loom" }));
    fireEvent.click(await screen.findByRole("button", { name: "Intro" }));

    expect(onChange).toHaveBeenCalledWith({ pageId: SOURCE.id, headingBlockId: heading.id });
  });

  it("goes back from the heading step to the page list", async () => {
    seedBlocks({ [SOURCE.id]: [] });
    renderEmbed({}, { onChange: vi.fn() });

    fireEvent.click(screen.getByRole("button", { name: "Welcome to Loom" }));
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));

    expect(screen.getByRole("textbox", { name: "Search pages" })).toBeInTheDocument();
  });

  it("picks the first match on Enter", async () => {
    seedBlocks({ [SOURCE.id]: [] });
    renderEmbed({}, { onChange: vi.fn() });
    const search = screen.getByRole("textbox", { name: "Search pages" });

    fireEvent.change(search, { target: { value: "other" } });
    fireEvent.keyDown(search, { key: "Enter" });

    expect(await screen.findByText("What should Other notes show?")).toBeInTheDocument();
  });

  it("removes the empty block on Backspace in an empty search, and not otherwise", () => {
    const onBackspaceEmpty = vi.fn();
    renderEmbed({}, { onChange: vi.fn(), onBackspaceEmpty });
    const search = screen.getByRole("textbox", { name: "Search pages" });

    fireEvent.change(search, { target: { value: "a" } });
    fireEvent.keyDown(search, { key: "Backspace" });
    expect(onBackspaceEmpty).not.toHaveBeenCalled();

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.keyDown(search, { key: "Backspace" });
    expect(onBackspaceEmpty).toHaveBeenCalledOnce();
  });

  it("focuses the search box so the reader can type at once", async () => {
    renderEmbed({}, { onChange: vi.fn() });

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Search pages" })).toHaveFocus(),
    );
  });

  it("has no accessibility violations while choosing", async () => {
    const { container } = renderEmbed({}, { onChange: vi.fn() });

    await expectNoA11yViolations(container);
  });
});

describe("PageEmbedBlockView: cost and damage", () => {
  it("shows the first 200 blocks of a huge source and says the rest is on the page", async () => {
    const many = Array.from({ length: 201 }, (_, index) =>
      text("paragraph", `P${index}`, index),
    );
    seedBlocks({ [SOURCE.id]: many });
    const { container } = renderEmbed({ pageId: SOURCE.id });

    expect(await screen.findByText("P199")).toBeInTheDocument();
    expect(screen.queryByText("P200")).not.toBeInTheDocument();
    expect(container.querySelectorAll(".block-text-static")).toHaveLength(200);
    expect(
      screen.getByText("Showing the first 200 blocks. Open the page to see the rest."),
    ).toBeInTheDocument();
  });

  it("does not read the source until the embed is near the screen", async () => {
    const observers: { callback: IntersectionObserverCallback }[] = [];
    class FakeObserver {
      constructor(callback: IntersectionObserverCallback) {
        observers.push({ callback });
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    seedBlocks({ [SOURCE.id]: [text("paragraph", "Far below", 0)] });
    renderEmbed({ pageId: SOURCE.id });

    expect(screen.getByText("Loading embedded page…")).toBeInTheDocument();
    expect(listBlocks).not.toHaveBeenCalled();

    act(() => {
      for (const { callback } of observers) {
        callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
    });

    expect(await screen.findByText("Far below")).toBeInTheDocument();
    expect(listBlocks).toHaveBeenCalledTimes(1);
  });

  it("keeps a damaged source from taking the page down: the header stays and the body says unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    readTableContent.mockImplementation(() => {
      throw new Error("damaged table");
    });
    seedBlocks({
      [SOURCE.id]: [makeBlock("table", { rows: [["A"]] }, { pageId: SOURCE.id, order: 0 })],
    });
    renderEmbed({ pageId: SOURCE.id });

    expect(await screen.findByText("This page is not available")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Welcome to Loom" })).toBeInTheDocument();
  });

  it("handles a click on a chip in an embed inside an embed once, not once per level", async () => {
    const openTab = vi.spyOn(useTabsStore.getState(), "openTab").mockImplementation(() => {});
    const chip = `<span data-page-link="" data-page-id="${HOST.id}" class="page-link-chip">↗ Host</span>`;
    seedBlocks({
      [SOURCE.id]: [makeBlock("pageEmbed", { pageId: OTHER.id }, { pageId: SOURCE.id })],
      [OTHER.id]: [makeBlock("paragraph", { html: `<p>Go ${chip}</p>` }, { pageId: OTHER.id })],
    });
    renderEmbed({ pageId: SOURCE.id });

    fireEvent.click(await screen.findByText("↗ Host"), { ctrlKey: true });

    expect(openTab).toHaveBeenCalledTimes(1);
  });
});
