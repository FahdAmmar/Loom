import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { todayDateKey } from "@/api/dailyNotes";
import { ToastProvider } from "@/components/ui/toast";
import { reorderPages } from "@/features/database/boardUtils";
import { DatabaseBlockView } from "@/features/database/components/DatabaseBlockView";
import { readDatabaseContent } from "@/features/database/viewConfig";
import { formatDateKey } from "@/lib/calendar";
import { usePageStore } from "@/stores/usePageStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage } from "@/test/fixtures";
import type { Page, PageProperty } from "@/types/entities";

const PAGE_ID = "db-page";

const { PROPERTIES } = vi.hoisted(() => {
  const status = (pageId: string, value: string) => ({
    id: `prop-${pageId}`,
    pageId,
    key: "Status",
    type: "select" as const,
    value,
  });
  return {
    PROPERTIES: [
      status("row-meeting", "Draft"),
      status("row-research", "Published"),
      status("row-ideas", "Draft"),
    ] satisfies PageProperty[],
  };
});

vi.mock("@/api/pageProperties", () => ({
  getPropertiesForPages: vi.fn(async () => PROPERTIES),
  updatePropertyValue: vi.fn(async (id: string, value: PageProperty["value"]) => ({
    ...PROPERTIES.find((property) => property.id === id)!,
    value,
  })),
  addProperty: vi.fn(),
  addPropertyToPages: vi.fn(),
}));

// jsdom has no <dialog> modal support; a minimal stand-in keeps the open state observable.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

/** What the block would have stored: the last content the view asked to save. */
let stored: Record<string, unknown> = {};

function Harness({ initial }: { initial: Record<string, unknown> }) {
  const [content, setContent] = useState(initial);
  return (
    <MemoryRouter>
      <ToastProvider>
        <DatabaseBlockView
          pageId={PAGE_ID}
          content={content}
          // Same merge as BlockRow: keys the view does not own are kept.
          onChange={(next) => {
            const merged = { ...content, ...next };
            stored = merged;
            setContent(merged);
          }}
        />
      </ToastProvider>
    </MemoryRouter>
  );
}

async function openBlock(initial: Record<string, unknown> = {}) {
  stored = initial;
  const utils = render(<Harness initial={initial} />);
  // The table appears once the rows' properties have loaded; a filter may hide any one row.
  await screen.findByRole("table");
  return utils;
}

/** Closes the block and opens it again with what it stored, as a reload does. */
async function reopen(utils: { unmount: () => void }) {
  utils.unmount();
  return openBlock(stored);
}

const savedViews = () => readDatabaseContent(stored).views;
const rowLink = (name: string) => screen.queryByRole("link", { name });
const tabs = () => screen.getAllByRole("tab");
const selectedTab = () => screen.getByRole("tab", { selected: true });

function addFilter(value: string) {
  fireEvent.click(screen.getByRole("button", { name: "Filter" }));
  fireEvent.change(screen.getByLabelText("Filter field"), { target: { value: "Status" } });
  fireEvent.change(screen.getByLabelText("Filter value"), { target: { value } });
}

/** Opens the "Add view" menu and picks the type of the new view from it. */
function addView(type = "Table", buttonName = "Add view") {
  fireEvent.keyDown(screen.getByRole("button", { name: buttonName }), { key: "Enter" });
  fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: type }));
}

function openViewMenu() {
  fireEvent.keyDown(screen.getByRole("button", { name: /^Options for view/ }), {
    key: "Enter",
  });
  return screen.getByRole("menu");
}

beforeEach(() => {
  usePageStore.setState({
    pagesById: Object.fromEntries(
      [
        makePage({ id: PAGE_ID, title: "Notes" }),
        makePage({ id: "row-meeting", parentId: PAGE_ID, title: "Meeting notes", order: 0 }),
        makePage({ id: "row-research", parentId: PAGE_ID, title: "Research notes", order: 1 }),
        makePage({ id: "row-ideas", parentId: PAGE_ID, title: "Ideas", order: 2 }),
      ].map((page) => [page.id, page]),
    ),
  });
});

afterEach(() => {
  cleanup();
  usePageStore.setState({ pagesById: {} });
  useSettingsStore.getState().setDirection("ltr");
});

describe("a database block with no stored views", () => {
  it("opens as one table view that shows every row", async () => {
    await openBlock();

    expect(tabs()).toHaveLength(1);
    expect(selectedTab()).toHaveTextContent("Table");
    expect(rowLink("Research notes")).toBeInTheDocument();
    expect(rowLink("Ideas")).toBeInTheDocument();
  });

  it("does not write anything until the reader changes a setting", async () => {
    await openBlock({ viewType: "table" });

    expect(stored).toEqual({ viewType: "table" });
  });
});

describe("saving the settings of a view in the block", () => {
  it("saves a filter, and the rows follow it", async () => {
    await openBlock();

    addFilter("Published");

    expect(rowLink("Meeting notes")).not.toBeInTheDocument();
    expect(rowLink("Research notes")).toBeInTheDocument();
    expect(savedViews()[0].filters).toMatchObject([
      { key: "Status", operator: "equals", value: "Published" },
    ]);
  });

  it("saves the sort through its three states", async () => {
    await openBlock();
    const header = () => screen.getByRole("button", { name: "Status" });

    fireEvent.click(header());
    expect(savedViews()[0].sort).toEqual({ key: "Status", direction: "asc" });
    fireEvent.click(header());
    expect(savedViews()[0].sort).toEqual({ key: "Status", direction: "desc" });
    fireEvent.click(header());
    expect(savedViews()[0].sort).toBeNull();
  });

  it("saves the grouping", async () => {
    await openBlock();

    fireEvent.change(screen.getByLabelText("Group by"), { target: { value: "Status" } });

    expect(savedViews()[0].groupKey).toBe("Status");
    expect(screen.getAllByRole("rowheader").length).toBeGreaterThan(0);
  });

  it("keeps the keys of the block that the views do not own", async () => {
    await openBlock({ viewType: "table" });

    fireEvent.change(screen.getByLabelText("Group by"), { target: { value: "Status" } });

    expect(stored.viewType).toBe("table");
  });

  it("applies the saved settings when the block is opened again", async () => {
    const first = await openBlock();
    addFilter("Published");
    fireEvent.change(screen.getByLabelText("Group by"), { target: { value: "Status" } });

    await reopen(first);

    expect(rowLink("Meeting notes")).not.toBeInTheDocument();
    expect(rowLink("Research notes")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter value")).toHaveValue("Published");
    expect(screen.getByLabelText("Group by")).toHaveValue("Status");
  });

  it("ignores a setting for a column that no longer exists, and keeps it visible", async () => {
    await openBlock({
      views: [
        {
          id: "v1",
          name: "",
          type: "table",
          groupKey: "Gone",
          sort: { key: "Gone", direction: "asc" },
          filters: [{ id: "f1", key: "Gone", operator: "equals", value: "x" }],
        },
      ],
      activeViewId: "v1",
    });

    expect(rowLink("Meeting notes")).toBeInTheDocument();
    expect(rowLink("Research notes")).toBeInTheDocument();
    expect(screen.getByLabelText("Filter field")).toHaveValue("Gone");
    expect(screen.getByLabelText("Group by")).toHaveValue("");
  });

  it("repairs damaged stored views instead of failing", async () => {
    await openBlock({ views: [{ nonsense: true }, "x"], activeViewId: 42 });

    expect(tabs()).toHaveLength(1);
    expect(rowLink("Research notes")).toBeInTheDocument();
  });
});

describe("the summary row of a table view", () => {
  const summary = () => screen.getByLabelText("Calculate Status") as HTMLSelectElement;

  it("shows the row count, and no summary until one is chosen", async () => {
    await openBlock();

    expect(screen.getByRole("rowheader", { name: "3 rows" })).toBeInTheDocument();
    expect(summary().value).toBe("none");
    expect(savedViews()[0].aggregates).toEqual({});
  });

  it("saves the chosen summary in the view, and the number follows the filter", async () => {
    await openBlock();

    fireEvent.change(summary(), { target: { value: "count" } });
    expect(savedViews()[0].aggregates).toEqual({ Status: "count" });
    expect(within(summary().closest("td")!).getByText("3")).toBeInTheDocument();

    addFilter("Published");
    expect(screen.getByRole("rowheader", { name: "1 row" })).toBeInTheDocument();
    expect(within(summary().closest("td")!).getByText("1")).toBeInTheDocument();
  });

  it("is still chosen when the block is opened again", async () => {
    const first = await openBlock();
    fireEvent.change(summary(), { target: { value: "empty" } });

    await reopen(first);

    expect(summary().value).toBe("empty");
    expect(within(summary().closest("td")!).getByText("0")).toBeInTheDocument();
  });

  it("belongs to the view it was chosen in", async () => {
    await openBlock();
    fireEvent.change(summary(), { target: { value: "count" } });

    addView("Table");

    expect(summary().value).toBe("none");
    expect(savedViews()[0].aggregates).toEqual({ Status: "count" });
    expect(savedViews()[1].aggregates).toEqual({});
  });

  it("is hidden while a filter leaves no rows", async () => {
    await openBlock();

    addFilter("Archived");

    expect(screen.queryByLabelText("Calculate Status")).toBeNull();
  });
});

describe("several views in one block", () => {
  it("adds a view that starts clean and shows it", async () => {
    await openBlock();
    addFilter("Published");

    addView();

    expect(tabs().map((tab) => tab.textContent)).toEqual(["Table", "Table 2"]);
    expect(selectedTab()).toHaveTextContent("Table 2");
    expect(rowLink("Meeting notes")).toBeInTheDocument();
    expect(screen.queryByLabelText("Filter value")).not.toBeInTheDocument();
  });

  it("keeps the settings of each view apart, and remembers the one on screen", async () => {
    const first = await openBlock();
    addFilter("Published");
    addView();
    fireEvent.change(screen.getByLabelText("Group by"), { target: { value: "Status" } });

    fireEvent.click(tabs()[0]);
    expect(screen.getByLabelText("Filter value")).toHaveValue("Published");
    expect(screen.getByLabelText("Group by")).toHaveValue("");
    expect(rowLink("Meeting notes")).not.toBeInTheDocument();

    fireEvent.click(tabs()[1]);
    expect(rowLink("Meeting notes")).toBeInTheDocument();
    expect(screen.getByLabelText("Group by")).toHaveValue("Status");

    await reopen(first);
    expect(selectedTab()).toHaveTextContent("Table 2");
    fireEvent.click(tabs()[0]);
    expect(screen.getByLabelText("Filter value")).toHaveValue("Published");
  });

  it("duplicates a view together with its settings", async () => {
    await openBlock();
    addFilter("Published");

    fireEvent.click(within(openViewMenu()).getByRole("menuitem", { name: "Duplicate" }));

    expect(tabs().map((tab) => tab.textContent)).toEqual(["Table", "Table copy"]);
    expect(selectedTab()).toHaveTextContent("Table copy");
    expect(screen.getByLabelText("Filter value")).toHaveValue("Published");
    // The copy has its own filter: changing it leaves the original alone.
    fireEvent.change(screen.getByLabelText("Filter value"), { target: { value: "Draft" } });
    fireEvent.click(tabs()[0]);
    expect(screen.getByLabelText("Filter value")).toHaveValue("Published");
  });

  it("renames a view, and an empty name brings back the name of its type", async () => {
    await openBlock();

    fireEvent.click(within(openViewMenu()).getByRole("menuitem", { name: "Rename" }));
    const input = screen.getByRole("textbox", { name: "View name" });
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "  Published only " } });
    fireEvent.submit(input);

    expect(selectedTab()).toHaveTextContent("Published only");
    expect(savedViews()[0].name).toBe("Published only");
    expect(selectedTab()).toHaveFocus();

    fireEvent.click(within(openViewMenu()).getByRole("menuitem", { name: "Rename" }));
    fireEvent.change(screen.getByRole("textbox", { name: "View name" }), {
      target: { value: "" },
    });
    fireEvent.submit(screen.getByRole("textbox", { name: "View name" }));

    expect(selectedTab()).toHaveTextContent("Table");
    expect(savedViews()[0].name).toBe("");
  });

  it("keeps the old name when renaming is cancelled with Escape", async () => {
    await openBlock();

    fireEvent.click(within(openViewMenu()).getByRole("menuitem", { name: "Rename" }));
    const input = screen.getByRole("textbox", { name: "View name" });
    fireEvent.change(input, { target: { value: "Changed my mind" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(screen.queryByRole("textbox", { name: "View name" })).not.toBeInTheDocument();
    expect(selectedTab()).toHaveTextContent("Table");
    expect(savedViews()[0].name).toBe("");
  });

  it("never offers to delete the last view", async () => {
    await openBlock();

    const remove = within(openViewMenu()).getByRole("menuitem", { name: "Delete" });

    expect(remove).toHaveAttribute("aria-disabled", "true");
  });

  it("deletes the shown view only after confirming, and shows its neighbour", async () => {
    await openBlock();
    addView();

    fireEvent.click(within(openViewMenu()).getByRole("menuitem", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: /Delete view/ });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(tabs()).toHaveLength(2);

    fireEvent.click(within(openViewMenu()).getByRole("menuitem", { name: "Delete" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: /Delete view/ })).getByRole("button", {
        name: "Delete view",
      }),
    );

    expect(tabs().map((tab) => tab.textContent)).toEqual(["Table"]);
    expect(selectedTab()).toHaveTextContent("Table");
  });
});

describe("the tab strip", () => {
  async function openWithThreeViews(addViewName = "Add view", tableName = "Table") {
    await openBlock();
    addView(tableName, addViewName);
    addView(tableName, addViewName);
    fireEvent.click(tabs()[0]);
  }

  it("is a tablist whose tabs control one tab panel", async () => {
    await openBlock();

    const panel = screen.getByRole("tabpanel");

    expect(screen.getByRole("tablist", { name: "Views" })).toBeInTheDocument();
    expect(selectedTab()).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveAccessibleName("Table");
    expect(within(panel).getByRole("table")).toBeInTheDocument();
  });

  it("puts only the shown tab in the tab order", async () => {
    await openWithThreeViews();

    expect(tabs().map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
  });

  it("moves with the arrow keys, wraps around and jumps with Home and End", async () => {
    await openWithThreeViews();

    fireEvent.keyDown(tabs()[0], { key: "ArrowRight" });
    expect(selectedTab()).toHaveTextContent("Table 2");
    expect(selectedTab()).toHaveFocus();

    fireEvent.keyDown(tabs()[1], { key: "End" });
    expect(selectedTab()).toHaveTextContent("Table 3");

    fireEvent.keyDown(tabs()[2], { key: "ArrowRight" });
    expect(selectedTab()).toHaveTextContent("Table");
    expect(tabs()[0]).toHaveFocus();

    fireEvent.keyDown(tabs()[0], { key: "ArrowLeft" });
    expect(selectedTab()).toHaveTextContent("Table 3");

    fireEvent.keyDown(tabs()[2], { key: "Home" });
    expect(selectedTab()).toHaveTextContent("Table");
  });

  it("reverses the arrow keys in a right-to-left interface", async () => {
    // Choosing right-to-left also switches the interface to Arabic.
    useSettingsStore.getState().setDirection("rtl");
    await openWithThreeViews("إضافة عرض", "جدول");

    fireEvent.keyDown(tabs()[0], { key: "ArrowLeft" });
    expect(tabs()[1]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(tabs()[1], { key: "ArrowRight" });
    expect(tabs()[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs()[0]).toHaveFocus();
  });

  it("has no accessibility violations (axe)", async () => {
    const { container } = await openBlock();
    addView();

    await expectNoA11yViolations(container);
  });
});

describe("a board view in the block", () => {
  const boardColumns = () => screen.findByRole("group", { name: "Board columns" });

  async function openBoard() {
    const utils = await openBlock();
    addView("Board");
    await boardColumns();
    return utils;
  }

  it("is added from the type picker, named after its type, and replaces the table on screen", async () => {
    await openBoard();

    expect(tabs().map((tab) => tab.textContent)).toEqual(["Table", "Board"]);
    expect(selectedTab()).toHaveTextContent("Board");
    expect(savedViews().map((view) => view.type)).toEqual(["table", "board"]);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Draft" })).getByRole("link", {
        name: /Meeting notes/,
      }),
    ).toBeInTheDocument();
  });

  it("is still the view on screen after a reload", async () => {
    const first = await openBoard();

    first.unmount();
    render(<Harness initial={stored} />);

    expect(await boardColumns()).toBeInTheDocument();
    expect(selectedTab()).toHaveTextContent("Board");
  });

  it("starts with its own filters, apart from the table's", async () => {
    await openBlock();
    addFilter("Published");

    addView("Board");
    await boardColumns();

    expect(screen.queryByLabelText("Filter value")).not.toBeInTheDocument();
    expect(rowLink("Meeting notes")).toBeInTheDocument();
  });

  it("saves a card's new column, and the table view shows the same value", async () => {
    await openBoard();

    fireEvent.keyDown(
      screen.getByRole("button", { name: "Move Meeting notes to another column" }),
      {
        key: "Enter",
      },
    );
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Published" }));
    await waitFor(() =>
      expect(
        within(screen.getByRole("region", { name: "Published" })).getByRole("link", {
          name: /Meeting notes/,
        }),
      ).toBeInTheDocument(),
    );

    fireEvent.click(tabs()[0]);
    const row = (await screen.findByRole("link", { name: "Meeting notes" })).closest("tr")!;

    expect(within(row).getByRole("combobox")).toHaveValue("Published");
  });

  it("saves a sort in the board's own view and leaves the table's alone", async () => {
    await openBoard();

    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "Status" } });

    const [table, board] = savedViews();
    expect(board.sort).toEqual({ key: "Status", direction: "asc" });
    expect(table.sort).toBeNull();
    expect(screen.getByRole("button", { name: "Ascending" })).toBeInTheDocument();
  });

  describe("placing a card by hand", () => {
    const savePageOrder = vi.fn();
    const originalMovePage = usePageStore.getState().movePage;

    beforeEach(() => {
      // Stands in for the store action, whose API call has no database behind it in this test.
      usePageStore.setState({
        movePage: async (id, parentId, index) => {
          savePageOrder(id, parentId, index);
          const rows = Object.values(usePageStore.getState().pagesById)
            .filter((page) => page.parentId === parentId)
            .sort((a, b) => a.order - b.order);
          const renumbered: Record<string, Page> = {};
          reorderPages(rows, id, index).forEach((page, order) => {
            renumbered[page.id] = { ...page, order };
          });
          usePageStore.setState((state) => ({
            pagesById: { ...state.pagesById, ...renumbered },
          }));
          return true;
        },
      });
    });

    afterEach(() => {
      usePageStore.setState({ movePage: originalMovePage });
      savePageOrder.mockClear();
    });

    it("saves the new page order of the block's rows, and the board shows it", async () => {
      await openBoard();
      const draft = () =>
        within(screen.getByRole("region", { name: "Draft" }))
          .getAllByRole("link")
          .map((link) => link.textContent);
      expect(draft()).toEqual(["Meeting notes", "Ideas"]);

      fireEvent.keyDown(
        screen.getByRole("button", { name: "Move Meeting notes to another column" }),
        { key: "Enter" },
      );
      fireEvent.click(screen.getByRole("menuitem", { name: "Move down" }));

      // Among the other rows (Research notes, Ideas), after Ideas is index 2, under this page.
      await waitFor(() => expect(draft()).toEqual(["Ideas", "Meeting notes"]));
      expect(savePageOrder).toHaveBeenCalledWith("row-meeting", PAGE_ID, 2);
    });

    it("puts the card back, with a message, when the page store reports a failure", async () => {
      usePageStore.setState({ movePage: async () => false });
      await openBoard();

      fireEvent.keyDown(
        screen.getByRole("button", { name: "Move Meeting notes to another column" }),
        { key: "Enter" },
      );
      fireEvent.click(screen.getByRole("menuitem", { name: "Move down" }));

      expect(
        await screen.findByText("Couldn't change the order. Nothing was changed."),
      ).toBeVisible();
      expect(
        within(screen.getByRole("region", { name: "Draft" }))
          .getAllByRole("link")
          .map((link) => link.textContent),
      ).toEqual(["Meeting notes", "Ideas"]);
    });
  });
});

describe("a gallery view in the block", () => {
  const gallery = () => screen.findByRole("list", { name: "Pages as cards" });

  async function openGallery() {
    const utils = await openBlock();
    addView("Gallery");
    return utils;
  }

  it("is added from the type picker, named after its type, and replaces the table on screen", async () => {
    await openGallery();

    const cards = within(await gallery()).getAllByRole("link");
    expect(cards.map((card) => card.textContent)).toEqual([
      "Meeting notes",
      "Research notes",
      "Ideas",
    ]);
    expect(tabs().map((tab) => tab.textContent)).toEqual(["Table", "Gallery"]);
    expect(selectedTab()).toHaveTextContent("Gallery");
    expect(savedViews().map((view) => view.type)).toEqual(["table", "gallery"]);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("keeps its card properties and is still on screen after a reload", async () => {
    const first = await openGallery();
    await gallery();

    fireEvent.keyDown(screen.getByRole("button", { name: "Card properties" }), {
      key: "Enter",
    });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Status" }));
    expect(savedViews()[1].visibleProperties).toEqual(["Status"]);

    // Not `reopen`: that helper waits for a table, and this block now opens on its gallery.
    first.unmount();
    render(<Harness initial={stored} />);
    await gallery();

    expect(selectedTab()).toHaveTextContent("Gallery");
    // "Meeting notes" and "Ideas" are both Draft, so two cards carry the chip.
    expect(await screen.findAllByText("Status: Draft", { selector: "span" })).toHaveLength(2);
  });

  it("keeps its filters apart from the table's", async () => {
    await openBlock();
    addFilter("Published");
    expect(rowLink("Ideas")).not.toBeInTheDocument();

    addView("Gallery");
    const cards = within(await gallery()).getAllByRole("link");
    expect(cards).toHaveLength(3);
  });
});

describe("a calendar view in the block", () => {
  const calendarGrid = () => screen.findByRole("grid", { name: /^Calendar, / });
  const today = todayDateKey();
  const dateProperty = (pageId: string, value: string | null) =>
    ({ id: `due-${pageId}`, pageId, key: "Due", type: "date", value }) as PageProperty;

  async function openCalendar() {
    const utils = await openBlock();
    addView("Calendar");
    return utils;
  }

  afterEach(() => {
    // Take away the date properties a test gave the rows.
    const rows = (PROPERTIES as PageProperty[]).filter((property) => property.key === "Due");
    for (const row of rows) PROPERTIES.splice(PROPERTIES.indexOf(row as never), 1);
  });

  it("is added from the type picker, named after its type, and replaces the table on screen", async () => {
    await openCalendar();

    expect(await screen.findByText("No Date property yet")).toBeInTheDocument();
    expect(tabs().map((tab) => tab.textContent)).toEqual(["Table", "Calendar"]);
    expect(selectedTab()).toHaveTextContent("Calendar");
    expect(savedViews().map((view) => view.type)).toEqual(["table", "calendar"]);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("is still the view on screen after a reload", async () => {
    PROPERTIES.push(dateProperty("row-meeting", today) as never);
    const first = await openCalendar();
    await calendarGrid();

    first.unmount();
    render(<Harness initial={stored} />);

    expect(await calendarGrid()).toBeInTheDocument();
    expect(selectedTab()).toHaveTextContent("Calendar");
  });

  it("puts each row on its date, and the rows with no date in the tray", async () => {
    PROPERTIES.push(dateProperty("row-meeting", today) as never);
    await openCalendar();
    await calendarGrid();

    // A browser calls a <td> of a role="grid" table a gridcell; Testing Library only knows "cell".
    const day = screen.getByRole("cell", {
      name: new RegExp(`^${formatDateKey(today, "en")}`),
    });
    expect(within(day).getByRole("link", { name: "Meeting notes" })).toBeInTheDocument();
    const tray = screen.getByRole("region", { name: /^No date/ });
    expect(
      within(tray)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Research notes", "Ideas"]);
  });

  it("starts with its own filters, apart from the table's", async () => {
    PROPERTIES.push(dateProperty("row-meeting", today) as never);
    await openBlock();
    addFilter("Published");

    addView("Calendar");
    await calendarGrid();

    expect(screen.queryByLabelText("Filter value")).not.toBeInTheDocument();
    expect(rowLink("Meeting notes")).toBeInTheDocument();
  });

  it("saves a new date in the properties the table view shows too", async () => {
    PROPERTIES.push(dateProperty("row-meeting", today) as never);
    await openCalendar();
    await calendarGrid();

    fireEvent.keyDown(screen.getByRole("button", { name: "Date options for Meeting notes" }), {
      key: "Enter",
    });
    fireEvent.click(screen.getByRole("menuitem", { name: "Clear date" }));

    await waitFor(() =>
      expect(
        within(screen.getByRole("region", { name: /^No date/ }))
          .getAllByRole("link")
          .map((link) => link.textContent),
      ).toContain("Meeting notes"),
    );

    fireEvent.click(screen.getByRole("tab", { name: "Table" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    const row = screen.getByRole("row", { name: /Meeting notes/ });
    expect(within(row).getByDisplayValue("")).toHaveAttribute("type", "date");
  });
});
