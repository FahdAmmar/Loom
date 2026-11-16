import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { reorderPages } from "@/features/database/boardUtils";
import { DatabaseBoardView } from "@/features/database/components/DatabaseBoardView";
import { deriveTableColumns } from "@/features/database/tableUtils";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage, makeProperty } from "@/test/fixtures";
import type { Page, PageProperty } from "@/types/entities";

const { addProperty, updatePropertyValue, addSelectOptionsToPages } = vi.hoisted(() => ({
  addProperty: vi.fn(),
  updatePropertyValue: vi.fn(),
  addSelectOptionsToPages: vi.fn(),
}));

vi.mock("@/api/pageProperties", () => ({
  addProperty,
  updatePropertyValue,
  addSelectOptionsToPages,
}));

const OPTIONS = ["Todo", "Doing", "Done"];
const PAGES = [
  makePage({ id: "a", title: "Write intro", icon: "✍️", order: 0 }),
  makePage({ id: "b", title: "Draw cover", order: 1 }),
  makePage({ id: "c", title: "Proofread", order: 2 }),
];

const status = (pageId: string, value: string | null): PageProperty =>
  makeProperty({ id: `status-${pageId}`, pageId, key: "Status", value, options: OPTIONS });
const owner = (pageId: string, value: string): PageProperty =>
  makeProperty({ id: `owner-${pageId}`, pageId, key: "Owner", type: "text", value });

const STATUS_BY_PAGE: Record<string, string> = { a: "Todo", b: "Doing" };

// a is Todo, b is Doing, c has no Status at all.
const initialProperties = () => [status("a", "Todo"), status("b", "Doing"), owner("a", "Sara")];

const onSettingsChange = vi.fn();
const onAddPage = vi.fn();
/** Records the reorders the board asks the page store for. */
const reorderPage = vi.fn();

type BoardProps = Partial<ComponentProps<typeof DatabaseBoardView>>;

function Harness({
  properties: startProperties = initialProperties(),
  pages: initialPages = PAGES,
  ...overrides
}: BoardProps) {
  const [properties, setProperties] = useState(startProperties);
  const [pages, setPages] = useState(initialPages);
  // Stands in for the page store: it saves a reorder and then hands the new order back.
  const saveReorder = async (pageId: string, index: number) => {
    reorderPage(pageId, index);
    setPages((current) => reorderPages(current, pageId, index));
    return true;
  };
  return (
    <MemoryRouter>
      <ToastProvider>
        <DatabaseBoardView
          pages={pages}
          properties={properties}
          columns={deriveTableColumns(properties)}
          filters={[]}
          sort={null}
          boardGroupKey=""
          visibleProperties={[]}
          onSettingsChange={onSettingsChange}
          onPropertiesChange={setProperties}
          onAddPage={onAddPage}
          onReorderPage={saveReorder}
          {...overrides}
        />
      </ToastProvider>
    </MemoryRouter>
  );
}

const column = (name: string) => screen.getByRole("region", { name });
const cardsIn = (name: string) =>
  within(column(name))
    .queryAllByRole("link")
    .map((link) => link.textContent);

/** The region dnd-kit speaks through; the toasts have a `status` of their own. */
const liveRegion = () => document.querySelector<HTMLElement>('[aria-live="assertive"]')!;

function openMoveMenu(title: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Move ${title} to another column` }), {
    key: "Enter",
  });
  return screen.getByRole("group", { name: "Move to…" });
}

beforeEach(() => {
  addProperty.mockImplementation(async (pageId: string, key: string) =>
    makeProperty({ id: `new-${pageId}`, pageId, key, value: null, options: OPTIONS }),
  );
  updatePropertyValue.mockImplementation(async (id: string, value: PageProperty["value"]) =>
    makeProperty({ id, pageId: id.replace(/^(status|new)-/, ""), key: "Status", value }),
  );
  // What the real call returns for the board's two cards that have a Status.
  addSelectOptionsToPages.mockImplementation(
    async (pageIds: string[], key: string, names: string[]) =>
      pageIds
        .filter((id) => id in STATUS_BY_PAGE)
        .map((id) =>
          makeProperty({
            id: `status-${id}`,
            pageId: id,
            key,
            value: STATUS_BY_PAGE[id],
            options: [...OPTIONS, ...names],
          }),
        ),
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the columns", () => {
  it("shows one column per choice, empty ones included, and a last column for no value", () => {
    render(<Harness />);

    const names = screen
      .getAllByRole("region")
      .map((region) => region.getAttribute("aria-labelledby"));

    expect(names).toHaveLength(4);
    expect(cardsIn("Todo")).toEqual(["✍️Write intro"]);
    expect(cardsIn("Doing")).toEqual(["Draw cover"]);
    expect(cardsIn("Done")).toEqual([]);
    expect(cardsIn("No value")).toEqual(["Proofread"]);
  });

  it("counts the cards of each column", () => {
    render(<Harness />);

    expect(within(column("Todo")).getByText("1 page")).toBeInTheDocument();
    expect(within(column("Done")).getByText("0 pages")).toBeInTheDocument();
  });

  it("links each card to its page", () => {
    render(<Harness />);

    expect(screen.getByRole("link", { name: /Draw cover/ })).toHaveAttribute(
      "href",
      "/w/ws-1/p/b",
    );
  });

  it("shows the chosen properties on the card, and only those", () => {
    render(<Harness visibleProperties={["Owner"]} />);

    expect(within(column("Todo")).getByText("Owner: Sara")).toBeInTheDocument();
    expect(screen.queryByText(/Status:/)).not.toBeInTheDocument();
  });

  it("keeps a column on screen when a filter hides all its cards", () => {
    render(
      <Harness filters={[{ id: "f", key: "Status", operator: "equals", value: "Doing" }]} />,
    );

    expect(cardsIn("Todo")).toEqual([]);
    expect(cardsIn("Doing")).toEqual(["Draw cover"]);
  });

  it("explains itself when there is no select property to group by", () => {
    render(<Harness properties={[owner("a", "Sara")]} />);

    expect(screen.getByText("No Select property yet")).toBeInTheDocument();
    expect(screen.queryAllByRole("region")).toHaveLength(0);
  });

  it("shows the empty state of a database with no sub-pages", () => {
    render(<Harness pages={[]} properties={[]} />);

    expect(screen.getByText("No sub-pages yet")).toBeInTheDocument();
  });
});

describe("the settings", () => {
  it("offers only select properties to group by, and saves the choice", () => {
    const properties = [
      ...initialProperties(),
      makeProperty({ id: "p1", pageId: "a", key: "Priority", type: "select", value: "High" }),
    ];
    render(<Harness properties={properties} />);

    const picker = screen.getByLabelText("Group by");

    expect(
      within(picker)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Priority", "Status"]);
    fireEvent.change(picker, { target: { value: "Status" } });
    expect(onSettingsChange).toHaveBeenCalledWith({ boardGroupKey: "Status" });
  });

  it("groups by the first select property while none is chosen", () => {
    render(<Harness boardGroupKey="" />);

    expect(screen.getByLabelText("Group by")).toHaveValue("Status");
  });

  it("switches card properties on and off, keeping the menu open", () => {
    render(<Harness visibleProperties={["Owner"]} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Card properties" }), {
      key: "Enter",
    });
    const item = screen.getByRole("menuitemcheckbox", { name: "Owner" });

    expect(item).toHaveAttribute("aria-checked", "true");
    fireEvent.click(item);
    expect(onSettingsChange).toHaveBeenCalledWith({ visibleProperties: [] });
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("does not offer the grouping property as a card property", () => {
    render(<Harness />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Card properties" }), {
      key: "Enter",
    });

    expect(screen.queryByRole("menuitemcheckbox", { name: "Status" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitemcheckbox", { name: "Owner" })).toBeInTheDocument();
  });
});

describe("moving a card from its menu", () => {
  it("lists every column and marks the one the card is in", () => {
    render(<Harness />);

    const menu = openMoveMenu("Write intro");
    const items = within(menu).getAllByRole("menuitemradio");

    expect(items.map((item) => item.textContent)).toEqual([
      "Todo",
      "Doing",
      "Done",
      "No value",
    ]);
    expect(within(menu).getByRole("menuitemradio", { name: "Todo" })).toBeChecked();
  });

  it("moves the card at once and saves the new value", async () => {
    let finish: () => void = () => {};
    updatePropertyValue.mockImplementationOnce(
      (id: string, value: PageProperty["value"]) =>
        new Promise((resolve) => {
          finish = () => resolve(makeProperty({ id, pageId: "a", key: "Status", value }));
        }),
    );
    render(<Harness />);

    fireEvent.click(
      within(openMoveMenu("Write intro")).getByRole("menuitemradio", { name: "Done" }),
    );

    // The save has not finished, yet the card is already where it was sent.
    await waitFor(() => expect(cardsIn("Done")).toEqual(["✍️Write intro"]));
    expect(cardsIn("Todo")).toEqual([]);
    expect(updatePropertyValue).toHaveBeenCalledWith("status-a", "Done");
    expect(
      screen.getByRole("button", { name: "Move Write intro to another column" }),
    ).toBeDisabled();

    await act(async () => finish());

    expect(cardsIn("Done")).toEqual(["✍️Write intro"]);
    expect(
      screen.getByRole("button", { name: "Move Write intro to another column" }),
    ).toBeEnabled();
  });

  it("creates the property first when the page has none", async () => {
    render(<Harness />);

    fireEvent.click(
      within(openMoveMenu("Proofread")).getByRole("menuitemradio", { name: "Doing" }),
    );

    await waitFor(() => expect(updatePropertyValue).toHaveBeenCalledWith("new-c", "Doing"));
    expect(addProperty).toHaveBeenCalledWith("c", "Status", "select", OPTIONS);
    expect(cardsIn("Doing")).toEqual(["Draw cover", "Proofread"]);
  });

  it("puts the card back and says so when saving fails", async () => {
    updatePropertyValue.mockRejectedValueOnce(new Error("offline"));
    render(<Harness />);

    fireEvent.click(
      within(openMoveMenu("Write intro")).getByRole("menuitemradio", { name: "Done" }),
    );

    expect(
      await screen.findByText("Couldn't move that page. Nothing was changed."),
    ).toBeInTheDocument();
    expect(cardsIn("Todo")).toEqual(["✍️Write intro"]);
    expect(cardsIn("Done")).toEqual([]);
  });

  it("does nothing when the card is sent to the column it is in", () => {
    render(<Harness />);

    fireEvent.click(
      within(openMoveMenu("Write intro")).getByRole("menuitemradio", { name: "Todo" }),
    );

    expect(updatePropertyValue).not.toHaveBeenCalled();
    expect(addProperty).not.toHaveBeenCalled();
  });
});

describe("adding a page to a column", () => {
  const created: Page = makePage({ id: "new", title: "Untitled" });

  it("creates the page and gives it the column's value", async () => {
    onAddPage.mockResolvedValue(created);
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Add a page to Doing" }));

    await waitFor(() => expect(updatePropertyValue).toHaveBeenCalledWith("new-new", "Doing"));
    expect(onAddPage).toHaveBeenCalledTimes(1);
    expect(addProperty).toHaveBeenCalledWith("new", "Status", "select", OPTIONS);
  });

  it("only creates the page when the column is the no-value one", async () => {
    onAddPage.mockResolvedValue(created);
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Add a page to No value" }));

    await waitFor(() => expect(onAddPage).toHaveBeenCalledTimes(1));
    expect(addProperty).not.toHaveBeenCalled();
    expect(updatePropertyValue).not.toHaveBeenCalled();
  });

  it("says so when the page cannot be created", async () => {
    onAddPage.mockRejectedValue(new Error("offline"));
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Add a page to Todo" }));

    expect(await screen.findByText("Couldn't add the page. Try again.")).toBeInTheDocument();
    expect(updatePropertyValue).not.toHaveBeenCalled();
  });
});

describe("dragging with the keyboard", () => {
  it("gives every card a handle that points at the instructions", () => {
    render(<Harness />);

    const handle = screen.getByRole("button", { name: "Drag Write intro" });
    const instructions = document.getElementById(handle.getAttribute("aria-describedby") ?? "");

    expect(instructions).toHaveTextContent(/press Space or Enter on its drag handle/);
    expect(instructions).toHaveTextContent(/up and down arrow keys/);
    expect(instructions).toHaveTextContent(/Move to, Move up and Move down/);
  });

  it("announces the pick-up, and the cancel", async () => {
    render(<Harness />);
    const handle = screen.getByRole("button", { name: "Drag Write intro" });

    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await waitFor(() =>
      expect(liveRegion()).toHaveTextContent("Picked up Write intro from Todo."),
    );

    fireEvent.keyDown(document, { code: "Escape", key: "Escape" });
    await waitFor(() =>
      expect(liveRegion()).toHaveTextContent("Move cancelled. Write intro is in Todo."),
    );
    expect(updatePropertyValue).not.toHaveBeenCalled();
  });
});

describe("accessibility", () => {
  it("has no axe violations", async () => {
    const { container } = render(<Harness visibleProperties={["Owner"]} />);

    await expectNoA11yViolations(container);
  });
});

// Four cards in one column, in page order a, b, c, d; Owner tells them apart for sorting and filters.
const STACK = [
  makePage({ id: "a", title: "Alpha", order: 0 }),
  makePage({ id: "b", title: "Bravo", order: 1 }),
  makePage({ id: "c", title: "Charlie", order: 2 }),
  makePage({ id: "d", title: "Delta", order: 3 }),
];
const stackProperties = (owners: Record<string, string | null> = {}): PageProperty[] =>
  STACK.flatMap(({ id }) => [
    status(id, "Todo"),
    ...(owners[id] ? [owner(id, owners[id])] : []),
  ]);

function openMenuOf(title: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Move ${title} to another column` }), {
    key: "Enter",
  });
  return screen.getByRole("menu");
}

describe("placing a card by hand", () => {
  it("offers Move up and Move down to a card in the middle of its column", () => {
    render(<Harness pages={STACK} properties={stackProperties()} />);

    const menu = openMenuOf("Bravo");

    expect(within(menu).getByRole("menuitem", { name: "Move up" })).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(within(menu).getByRole("menuitem", { name: "Move down" })).not.toHaveAttribute(
      "aria-disabled",
    );
  });

  it("cannot move the first card up", () => {
    render(<Harness pages={STACK} properties={stackProperties()} />);

    expect(
      within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move up" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("cannot move the last card down", () => {
    render(<Harness pages={STACK} properties={stackProperties()} />);

    expect(
      within(openMenuOf("Delta")).getByRole("menuitem", { name: "Move down" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("moves a card one place down, at once, and asks for the matching index", async () => {
    render(<Harness pages={STACK} properties={stackProperties()} />);

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move down" }));

    await waitFor(() =>
      expect(cardsIn("Todo")).toEqual(["Bravo", "Alpha", "Charlie", "Delta"]),
    );
    // Among the others (b, c, d), "after b" is index 1.
    expect(reorderPage).toHaveBeenCalledWith("a", 1);
  });

  it("moves a card one place up", async () => {
    render(<Harness pages={STACK} properties={stackProperties()} />);

    fireEvent.click(within(openMenuOf("Delta")).getByRole("menuitem", { name: "Move up" }));

    await waitFor(() =>
      expect(cardsIn("Todo")).toEqual(["Alpha", "Bravo", "Delta", "Charlie"]),
    );
    expect(reorderPage).toHaveBeenCalledWith("d", 2);
  });

  it("steps over rows a filter hides, and puts the card next to the one it passed", async () => {
    // Bravo has another owner, so the filter hides it: the column shows Alpha, Charlie, Delta.
    const owners = { a: "Sam", b: "Alan", c: "Sam", d: "Sam" };
    render(
      <Harness
        pages={STACK}
        properties={stackProperties(owners)}
        filters={[{ id: "f", key: "Owner", operator: "equals", value: "Sam" }]}
      />,
    );
    expect(cardsIn("Todo")).toEqual(["Alpha", "Charlie", "Delta"]);

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move down" }));

    // Among the others (b, c, d), "after c" is index 2, so Bravo stays where it was relative to it.
    await waitFor(() => expect(reorderPage).toHaveBeenCalledWith("a", 2));
    expect(cardsIn("Todo")).toEqual(["Charlie", "Alpha", "Delta"]);
  });

  it("tells a screen reader where the card is now", async () => {
    render(<Harness pages={STACK} properties={stackProperties()} />);

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move down" }));

    // The note sits in a live region of its own (an output); the toasts have another.
    const note = await screen.findByText("Alpha is now at position 2 of 4 in Todo.");
    expect(note.tagName).toBe("OUTPUT");
  });

  it("shows the move at once while it is saved, and clears it when the save ends", async () => {
    let finish: (saved: boolean) => void = () => {};
    const onReorderPage = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    render(
      <Harness pages={STACK} properties={stackProperties()} onReorderPage={onReorderPage} />,
    );

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move down" }));

    await waitFor(() =>
      expect(cardsIn("Todo")).toEqual(["Bravo", "Alpha", "Charlie", "Delta"]),
    );
    // The menu button stays enabled (keyboard focus must not be lost), but the next reorder waits.
    expect(screen.getByRole("button", { name: "Move Alpha to another column" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Drag Alpha" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(
      within(openMenuOf("Delta")).getByRole("menuitem", { name: "Move up" }),
    ).toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    await act(async () => finish(true));

    expect(screen.getByRole("button", { name: "Drag Alpha" })).toHaveAttribute(
      "aria-disabled",
      "false",
    );
  });

  it("puts the card back and says so when the page store could not save the move", async () => {
    render(
      <Harness
        pages={STACK}
        properties={stackProperties()}
        onReorderPage={vi.fn().mockResolvedValue(false)}
      />,
    );

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move down" }));

    expect(
      await screen.findByText("Couldn't change the order. Nothing was changed."),
    ).toBeVisible();
    expect(cardsIn("Todo")).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });

  it("puts the card back when saving throws", async () => {
    render(
      <Harness
        pages={STACK}
        properties={stackProperties()}
        onReorderPage={vi.fn().mockRejectedValue(new Error("offline"))}
      />,
    );

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move down" }));

    expect(
      await screen.findByText("Couldn't change the order. Nothing was changed."),
    ).toBeVisible();
    expect(cardsIn("Todo")).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });

  it("does not start a second reorder while one is being saved", async () => {
    let finish: (saved: boolean) => void = () => {};
    const onReorderPage = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    render(
      <Harness pages={STACK} properties={stackProperties()} onReorderPage={onReorderPage} />,
    );

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitem", { name: "Move down" }));
    fireEvent.click(within(openMenuOf("Delta")).getByRole("menuitem", { name: "Move up" }));

    expect(onReorderPage).toHaveBeenCalledTimes(1);
    await act(async () => finish(true));
  });
});

describe("sorting the cards", () => {
  const owners = { a: "Sam", b: "Alan", d: "Zed" };

  it("keeps page order when no sort is set", () => {
    render(<Harness pages={STACK} properties={stackProperties(owners)} />);

    expect(cardsIn("Todo")).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    expect(screen.queryByText(/Cards follow the sort/)).not.toBeInTheDocument();
  });

  it("sorts every column by the property, with the cards that have no value last", () => {
    render(
      <Harness
        pages={STACK}
        properties={stackProperties(owners)}
        sort={{ key: "Owner", direction: "asc" }}
      />,
    );

    expect(cardsIn("Todo")).toEqual(["Bravo", "Alpha", "Delta", "Charlie"]);
  });

  it("sorts downwards without sending the cards with no value to the top", () => {
    render(
      <Harness
        pages={STACK}
        properties={stackProperties(owners)}
        sort={{ key: "Owner", direction: "desc" }}
      />,
    );

    expect(cardsIn("Todo")).toEqual(["Delta", "Alpha", "Bravo", "Charlie"]);
  });

  it("explains why cards cannot be placed by hand, and drops the Move up and Move down items", () => {
    render(
      <Harness
        pages={STACK}
        properties={stackProperties(owners)}
        sort={{ key: "Owner", direction: "asc" }}
      />,
    );

    expect(screen.getByText(/Cards follow the sort/)).toBeInTheDocument();
    const menu = openMenuOf("Bravo");
    expect(within(menu).queryByRole("menuitem", { name: "Move up" })).not.toBeInTheDocument();
    expect(within(menu).queryByRole("menuitem", { name: "Move down" })).not.toBeInTheDocument();
    expect(within(menu).getByRole("menuitemradio", { name: "Todo" })).toBeInTheDocument();
  });

  it("ignores a sort on a property that is gone, and says nothing about it", () => {
    render(
      <Harness
        pages={STACK}
        properties={stackProperties(owners)}
        sort={{ key: "Deleted", direction: "asc" }}
      />,
    );

    expect(cardsIn("Todo")).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    expect(screen.queryByText(/Cards follow the sort/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Sort by")).toHaveValue("");
  });

  it("saves the sort chosen in the control to the view", () => {
    render(<Harness pages={STACK} properties={stackProperties(owners)} />);

    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "Owner" } });

    expect(onSettingsChange).toHaveBeenCalledWith({ sort: { key: "Owner", direction: "asc" } });
  });

  it("sorts by the property a card has just been moved to, before the save ends", async () => {
    let finish: () => void = () => {};
    updatePropertyValue.mockImplementationOnce(
      (id: string, value: PageProperty["value"]) =>
        new Promise((resolve) => {
          finish = () => resolve(makeProperty({ id, pageId: "a", key: "Status", value }));
        }),
    );
    render(
      <Harness
        pages={STACK}
        properties={stackProperties(owners)}
        sort={{ key: "Owner", direction: "asc" }}
      />,
    );

    fireEvent.click(within(openMenuOf("Alpha")).getByRole("menuitemradio", { name: "Done" }));

    await waitFor(() => expect(cardsIn("Done")).toEqual(["Alpha"]));
    expect(cardsIn("Todo")).toEqual(["Bravo", "Delta", "Charlie"]);
    await act(async () => finish());
  });
});

describe("adding a choice", () => {
  const open = () => fireEvent.click(screen.getByRole("button", { name: "New choice" }));
  const type = (text: string) =>
    fireEvent.change(screen.getByRole("textbox", { name: "Name of the new choice" }), {
      target: { value: text },
    });
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add choice" }));

  it("adds a column before the one for no value, saved for every row", async () => {
    render(<Harness />);

    open();
    type("  Review ");
    submit();

    expect(await screen.findByRole("region", { name: "Review" })).toBeInTheDocument();
    expect(addSelectOptionsToPages).toHaveBeenCalledWith(["a", "b", "c"], "Status", ["Review"]);
    const regions = screen.getAllByRole("region");
    expect(regions.at(-1)).toBe(column("No value"));
    expect(regions.at(-2)).toBe(column("Review"));
    expect(cardsIn("Review")).toEqual([]);
  });

  it("saves it for the rows a filter hides too", async () => {
    render(
      <Harness filters={[{ id: "f", key: "Status", operator: "equals", value: "Doing" }]} />,
    );

    open();
    type("Review");
    submit();

    await screen.findByRole("region", { name: "Review" });
    expect(addSelectOptionsToPages).toHaveBeenCalledWith(["a", "b", "c"], "Status", ["Review"]);
  });

  it("adds several columns from names separated by commas", async () => {
    render(<Harness />);

    open();
    type("Review, Blocked");
    submit();

    expect(await screen.findByRole("region", { name: "Blocked" })).toBeInTheDocument();
    expect(column("Review")).toBeInTheDocument();
    expect(addSelectOptionsToPages).toHaveBeenCalledWith(["a", "b", "c"], "Status", [
      "Review",
      "Blocked",
    ]);
  });

  it("lets a card be moved into the new column straight away", async () => {
    render(<Harness />);
    open();
    type("Review");
    submit();
    await screen.findByRole("region", { name: "Review" });

    fireEvent.click(
      within(openMoveMenu("Write intro")).getByRole("menuitemradio", { name: "Review" }),
    );

    await waitFor(() => expect(cardsIn("Review")).toEqual(["✍️Write intro"]));
    expect(updatePropertyValue).toHaveBeenCalledWith("status-a", "Review");
  });

  it("says what was added", async () => {
    render(<Harness />);

    open();
    type("Review");
    submit();

    expect(await screen.findByText("Added to Status: Review.")).toBeVisible();
  });

  it("refuses a name the board already has, without calling the API", () => {
    render(<Harness />);

    open();
    type("doing");
    submit();

    expect(screen.getByRole("alert")).toHaveTextContent("This choice already exists.");
    expect(addSelectOptionsToPages).not.toHaveBeenCalled();
  });

  it("keeps the form and the text, and says so, when saving fails", async () => {
    addSelectOptionsToPages.mockRejectedValueOnce(new Error("offline"));
    render(<Harness />);

    open();
    type("Review");
    submit();

    expect(await screen.findByText("Couldn't add the choice. Try again.")).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Name of the new choice" })).toHaveValue(
      "Review",
    );
    expect(screen.queryByRole("region", { name: "Review" })).not.toBeInTheDocument();
  });

  it("has no accessibility violations with the form open and an error shown", async () => {
    const { container } = render(<Harness />);

    open();
    type("Todo");
    submit();

    await expectNoA11yViolations(container);
  });
});

describe("the board with a sort and cards that can be reordered", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(
      <Harness
        pages={STACK}
        properties={stackProperties({ a: "Sam", b: "Alan" })}
        sort={{ key: "Owner", direction: "asc" }}
      />,
    );

    await expectNoA11yViolations(container);
  });

  it("has no accessibility violations in page order", async () => {
    const { container } = render(<Harness pages={STACK} properties={stackProperties()} />);

    await expectNoA11yViolations(container);
  });
});
