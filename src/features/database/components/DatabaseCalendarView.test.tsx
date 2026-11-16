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
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { DatabaseCalendarView } from "@/features/database/components/DatabaseCalendarView";
import { deriveTableColumns } from "@/features/database/tableUtils";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage, makeProperty } from "@/test/fixtures";
import type { Page, PageProperty } from "@/types/entities";

const { addProperty, updatePropertyValue } = vi.hoisted(() => ({
  addProperty: vi.fn(),
  updatePropertyValue: vi.fn(),
}));

vi.mock("@/api/pageProperties", () => ({ addProperty, updatePropertyValue }));

// jsdom has no <dialog> modal support; a minimal stand-in keeps the open state observable.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

// 14 Oct 2026 is a Wednesday; the month starts on a Thursday.
const TODAY = "2026-10-14";
const PAGES = [
  makePage({ id: "a", title: "Write intro", icon: "✍️", order: 0 }),
  makePage({ id: "b", title: "Draw cover", order: 1 }),
  makePage({ id: "c", title: "Proofread", order: 2 }),
  makePage({ id: "d", title: "Publish", order: 3 }),
  makePage({ id: "e", title: "Notes", order: 4 }),
  makePage({ id: "f", title: "Later", order: 5 }),
];

const due = (pageId: string, value: string | null): PageProperty =>
  makeProperty({ id: `due-${pageId}`, pageId, key: "Due", type: "date", value });
const owner = (pageId: string, value: string): PageProperty =>
  makeProperty({ id: `owner-${pageId}`, pageId, key: "Owner", type: "text", value });

// d has no Due at all, e has a damaged one, f is dated in the next month.
const initialProperties = () => [
  due("a", "2026-10-05"),
  due("b", "2026-10-05"),
  due("c", TODAY),
  due("e", "soon"),
  due("f", "2026-11-03"),
  owner("a", "Sara"),
];

const onSettingsChange = vi.fn();
const onAddPage = vi.fn();

type CalendarProps = Partial<ComponentProps<typeof DatabaseCalendarView>>;

function Harness({
  properties: startProperties = initialProperties(),
  pages: startPages = PAGES,
  holdAfterAdd,
  ...overrides
}: CalendarProps & {
  /** Keeps a created page in the list, with no date yet, until this settles. */
  holdAfterAdd?: Promise<void>;
}) {
  const [properties, setProperties] = useState(startProperties);
  const [pages, setPages] = useState(startPages);
  // Stands in for the page store: a created page joins the list at once.
  const addPage = async () => {
    const page = (await onAddPage()) as Page | undefined;
    if (page) setPages((current) => [...current, page]);
    await holdAfterAdd;
    return page;
  };
  return (
    <MemoryRouter>
      <ToastProvider>
        <DatabaseCalendarView
          pages={pages}
          properties={properties}
          columns={deriveTableColumns(properties)}
          filters={[]}
          dateKey=""
          todayKey={TODAY}
          onSettingsChange={onSettingsChange}
          onPropertiesChange={setProperties}
          onAddPage={addPage}
          {...overrides}
        />
      </ToastProvider>
    </MemoryRouter>
  );
}

// A browser exposes a <td> of a role="grid" table as a gridcell; Testing Library only knows "cell".
const day = (name: string) => screen.getByRole("cell", { name });
const chipsOn = (name: string) =>
  within(day(name))
    .queryAllByRole("link")
    .map((link) => link.textContent);
const trayChips = () =>
  within(screen.getByRole("region", { name: /No date/ }))
    .queryAllByRole("link")
    .map((link) => link.textContent);

const OCT_5 = "Monday, October 5, 2026, 2 pages";
const OCT_14 = "Wednesday, October 14, 2026, 1 page";

function openMenu(title: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Date options for ${title}` }), {
    key: "Enter",
  });
}

/** Opens the page's menu, picks "Change date…" and saves the date typed in the dialog. */
function changeDate(title: string, value: string) {
  openMenu(title);
  fireEvent.click(screen.getByRole("menuitem", { name: "Change date…" }));
  const dialog = screen.getByRole("dialog", { name: `Change the date of ${title}` });
  fireEvent.change(within(dialog).getByLabelText("Date"), { target: { value } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
}

beforeEach(() => {
  addProperty.mockImplementation(async (pageId: string, key: string, type: string) => {
    const property = makeProperty({
      id: `new-${pageId}`,
      pageId,
      key,
      type: type as PageProperty["type"],
      value: null,
    });
    return property;
  });
  // What the real call returns: the property that has this id, with its new value.
  updatePropertyValue.mockImplementation(async (id: string, value: PageProperty["value"]) =>
    makeProperty({
      id,
      pageId: id.replace(/^(due|new)-/, ""),
      key: "Due",
      type: "date",
      value,
    }),
  );
  onAddPage.mockResolvedValue(makePage({ id: "new", title: "Fresh page", order: 9 }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useSettingsStore.setState({ direction: "ltr" });
});

describe("the month", () => {
  it("shows each page on its day, in page order, with its icon and title", () => {
    render(<Harness />);

    expect(chipsOn(OCT_5)).toEqual(["✍️Write intro", "Draw cover"]);
    expect(chipsOn(OCT_14)).toEqual(["Proofread"]);
  });

  it("links each chip to its page", () => {
    render(<Harness />);

    expect(screen.getByRole("link", { name: /Draw cover/ })).toHaveAttribute(
      "href",
      "/w/ws-1/p/b",
    );
  });

  it("names the month and marks today", () => {
    render(<Harness />);

    expect(screen.getByText("October 2026")).toBeInTheDocument();
    expect(screen.getByRole("grid", { name: "Calendar, October 2026" })).toBeInTheDocument();
    expect(day(OCT_14)).toHaveAttribute("aria-current", "date");
    expect(day(OCT_5)).not.toHaveAttribute("aria-current");
  });

  it("starts the week on Sunday for English, with the full weekday names for screen readers", () => {
    render(<Harness />);

    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "SunSunday",
      "MonMonday",
      "TueTuesday",
      "WedWednesday",
      "ThuThursday",
      "FriFriday",
      "SatSaturday",
    ]);
    // 1 October is a Thursday: four blank cells come first, so the 1st is the fifth cell.
    expect(screen.getAllByRole("row")[1].querySelectorAll("td")[4]).toHaveAttribute(
      "data-date-key",
      "2026-10-01",
    );
  });

  it("flows right to left in Arabic and starts the week on Saturday", () => {
    useSettingsStore.setState({ direction: "rtl" });
    render(<Harness />);

    expect(screen.getByRole("grid", { name: "التقويم، أكتوبر 2026" })).toBeInTheDocument();
    const first = screen.getAllByRole("columnheader")[0];
    expect(first.textContent).toContain("السبت");
    // 1 October is a Thursday: five blanks after Saturday.
    expect(screen.getAllByRole("row")[1].querySelectorAll("td")[5]).toHaveAttribute(
      "data-date-key",
      "2026-10-01",
    );
  });

  it("moves between months and back to today", () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));

    expect(screen.getByText("November 2026")).toBeInTheDocument();
    expect(chipsOn("Tuesday, November 3, 2026, 1 page")).toEqual(["Later"]);
    expect(screen.queryByRole("cell", { name: OCT_5 })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    fireEvent.click(screen.getByRole("button", { name: "Today" }));

    expect(screen.getByText("October 2026")).toBeInTheDocument();
    expect(day(OCT_14)).toBeInTheDocument();
  });

  it("says how many pages are dated in other months", () => {
    render(<Harness />);

    expect(screen.getByText("1 more page is dated in another month.")).toBeInTheDocument();
  });

  it("shows only the pages the filter lets through, and keeps the tray in step", () => {
    render(
      <Harness filters={[{ id: "f", key: "Owner", operator: "equals", value: "Sara" }]} />,
    );

    expect(chipsOn("Monday, October 5, 2026, 1 page")).toEqual(["✍️Write intro"]);
    expect(screen.queryByRole("cell", { name: OCT_14 })).not.toBeInTheDocument();
    expect(trayChips()).toEqual([]);
  });
});

describe("pages with no date", () => {
  it("waits in a tray: pages without the property and pages with a damaged date", () => {
    render(<Harness />);

    expect(trayChips()).toEqual(["Publish", "Notes"]);
    expect(screen.getByRole("heading", { name: /No date/ })).toHaveTextContent("No date 2");
  });

  it("says so when every page has a date", () => {
    render(
      <Harness
        pages={PAGES.slice(0, 2)}
        properties={[due("a", "2026-10-05"), due("b", "2026-10-06")]}
      />,
    );

    expect(screen.getByText("Every page has a date.")).toBeInTheDocument();
  });
});

describe("the settings", () => {
  it("explains itself when there is no date property to place pages by", () => {
    render(<Harness properties={[owner("a", "Sara")]} />);

    expect(screen.getByText("No Date property yet")).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("shows the empty state of a database with no sub-pages", () => {
    render(<Harness pages={[]} properties={[]} />);

    expect(screen.getByText("No sub-pages yet")).toBeInTheDocument();
  });

  it("offers a choice of date property only when there are several, and saves it", () => {
    const { unmount } = render(<Harness />);
    expect(screen.queryByLabelText("Show by")).not.toBeInTheDocument();
    unmount();

    const start = [
      ...initialProperties(),
      makeProperty({ pageId: "a", key: "Start", type: "date", value: "2026-10-20" }),
    ];
    render(<Harness properties={start} dateKey="Start" />);

    const select = screen.getByLabelText("Show by");
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Due", "Start"]);
    expect(select).toHaveValue("Start");
    expect(chipsOn("Tuesday, October 20, 2026, 1 page")).toEqual(["✍️Write intro"]);

    fireEvent.change(select, { target: { value: "Due" } });

    expect(onSettingsChange).toHaveBeenCalledWith({ dateKey: "Due" });
  });

  it("falls back to the first date property when the stored one is gone", () => {
    render(<Harness dateKey="Gone" />);

    expect(chipsOn(OCT_5)).toEqual(["✍️Write intro", "Draw cover"]);
  });
});

describe("keyboard", () => {
  it("makes one day the tab stop, and the controls inside only that day's", () => {
    render(<Harness />);

    expect(day(OCT_14)).toHaveAttribute("tabindex", "0");
    expect(day(OCT_5)).toHaveAttribute("tabindex", "-1");
    expect(within(day(OCT_14)).getByRole("button", { name: "Drag Proofread" })).toHaveAttribute(
      "tabindex",
      "0",
    );
    expect(within(day(OCT_5)).getByRole("button", { name: "Drag Draw cover" })).toHaveAttribute(
      "tabindex",
      "-1",
    );
    expect(within(day(OCT_5)).getByRole("link", { name: /Draw cover/ })).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });

  it("moves focus with the arrow keys, a week at a time with up and down", () => {
    render(<Harness />);
    day(OCT_14).focus();

    fireEvent.keyDown(day(OCT_14), { key: "ArrowRight" });
    expect(day("Thursday, October 15, 2026")).toHaveFocus();

    fireEvent.keyDown(day("Thursday, October 15, 2026"), { key: "ArrowDown" });
    expect(day("Thursday, October 22, 2026")).toHaveFocus();

    fireEvent.keyDown(day("Thursday, October 22, 2026"), { key: "ArrowLeft" });
    fireEvent.keyDown(day("Wednesday, October 21, 2026"), { key: "ArrowUp" });
    expect(day(OCT_14)).toHaveFocus();
    expect(day(OCT_14)).toHaveAttribute("tabindex", "0");
  });

  it("goes to the start and end of the week with Home and End", () => {
    render(<Harness />);
    day(OCT_14).focus();

    fireEvent.keyDown(day(OCT_14), { key: "End" });
    expect(day("Saturday, October 17, 2026")).toHaveFocus();

    fireEvent.keyDown(day("Saturday, October 17, 2026"), { key: "Home" });
    expect(day("Sunday, October 11, 2026")).toHaveFocus();
  });

  it("follows focus into the next and previous month", () => {
    render(<Harness />);
    day("Saturday, October 31, 2026").focus();

    fireEvent.keyDown(day("Saturday, October 31, 2026"), { key: "ArrowRight" });

    expect(screen.getByText("November 2026")).toBeInTheDocument();
    expect(day("Sunday, November 1, 2026")).toHaveFocus();

    fireEvent.keyDown(day("Sunday, November 1, 2026"), { key: "ArrowLeft" });

    expect(screen.getByText("October 2026")).toBeInTheDocument();
    expect(day("Saturday, October 31, 2026")).toHaveFocus();
  });

  it("changes month with Page Down and Page Up, keeping the day", () => {
    render(<Harness />);
    day(OCT_14).focus();

    fireEvent.keyDown(day(OCT_14), { key: "PageDown" });
    expect(screen.getByText("November 2026")).toBeInTheDocument();
    expect(day("Saturday, November 14, 2026")).toHaveFocus();

    fireEvent.keyDown(day("Saturday, November 14, 2026"), { key: "PageUp" });
    expect(day(OCT_14)).toHaveFocus();
  });

  it("follows the screen in Arabic: the right arrow is the day before", () => {
    useSettingsStore.setState({ direction: "rtl" });
    render(<Harness />);
    const today = screen.getByRole("cell", { current: "date" });
    today.focus();

    fireEvent.keyDown(today, { key: "ArrowRight" });

    expect(document.activeElement).toHaveAttribute("data-date-key", "2026-10-13");
  });

  it("leaves keys pressed inside a control to that control", () => {
    render(<Harness />);
    day(OCT_14).focus();

    fireEvent.keyDown(within(day(OCT_14)).getByRole("button", { name: "Drag Proofread" }), {
      key: "ArrowRight",
    });

    expect(day("Thursday, October 15, 2026")).not.toHaveFocus();
    expect(screen.getByText("October 2026")).toBeInTheDocument();
  });

  it("ignores other keys and arrows pressed with a modifier", () => {
    render(<Harness />);
    day(OCT_14).focus();

    fireEvent.keyDown(day(OCT_14), { key: "a" });
    fireEvent.keyDown(day(OCT_14), { key: "ArrowRight", ctrlKey: true });

    expect(day(OCT_14)).toHaveFocus();
  });
});

describe("creating a page on a day", () => {
  const OCT_6 = "Tuesday, October 6, 2026";

  it("creates the page, gives it that date and shows it on the day", async () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: `Add a page on ${OCT_6}` }));

    await waitFor(() => expect(chipsOn(`${OCT_6}, 1 page`)).toEqual(["Fresh page"]));
    expect(onAddPage).toHaveBeenCalledTimes(1);
    expect(addProperty).toHaveBeenCalledWith("new", "Due", "date", undefined);
    expect(updatePropertyValue).toHaveBeenCalledWith("new-new", "2026-10-06");
    expect(screen.getByText(`Added a page on ${OCT_6}.`)).toBeInTheDocument();
  });

  it("draws the new page on its day as soon as it exists, never in the No date tray", async () => {
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    render(<Harness holdAfterAdd={hold} />);

    fireEvent.click(screen.getByRole("button", { name: `Add a page on ${OCT_6}` }));

    // The page is in the list, but its date is not saved yet.
    await waitFor(() => expect(chipsOn(`${OCT_6}, 1 page`)).toEqual(["Fresh page"]));
    expect(trayChips()).not.toContain("Fresh page");
    expect(updatePropertyValue).not.toHaveBeenCalled();

    release();
    expect(await screen.findByText(`Added a page on ${OCT_6}.`)).toBeInTheDocument();
    expect(chipsOn(`${OCT_6}, 1 page`)).toEqual(["Fresh page"]);
    expect(trayChips()).not.toContain("Fresh page");
  });

  it("adds one page at a time: every day's button waits until it is done", async () => {
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    render(<Harness holdAfterAdd={hold} />);

    fireEvent.click(screen.getByRole("button", { name: `Add a page on ${OCT_6}` }));

    const other = within(day(OCT_14)).getByRole("button", { name: /Add a page on Wednesday/ });
    await waitFor(() => expect(other).toBeDisabled());
    fireEvent.click(other);
    expect(onAddPage).toHaveBeenCalledTimes(1);

    release();
    await waitFor(() => expect(other).toBeEnabled());
  });

  it("also offers the button on a day that already has pages", async () => {
    render(<Harness />);

    fireEvent.click(within(day(OCT_5)).getByRole("button", { name: /Add a page on Monday/ }));

    await waitFor(() => expect(chipsOn("Monday, October 5, 2026, 3 pages")).toHaveLength(3));
  });

  it("tells the reader when the page could not be created", async () => {
    onAddPage.mockRejectedValueOnce(new Error("offline"));
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: `Add a page on ${OCT_6}` }));

    expect(await screen.findByText("Couldn't add the page. Try again.")).toBeInTheDocument();
    expect(addProperty).not.toHaveBeenCalled();
    expect(screen.getByRole("cell", { name: OCT_6 })).toBeInTheDocument();
  });

  it("says so when the page was created but could not be given the date", async () => {
    updatePropertyValue.mockRejectedValueOnce(new Error("offline"));
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: `Add a page on ${OCT_6}` }));

    expect(
      await screen.findByText("The page was added, but couldn't be given that date."),
    ).toBeInTheDocument();
    await waitFor(() => expect(trayChips()).toContain("Fresh page"));
  });
});

describe("changing a date from the menu", () => {
  it("moves the page to the chosen day and says so", async () => {
    render(<Harness />);

    changeDate("Draw cover", "2026-10-20");

    await waitFor(() =>
      expect(chipsOn("Tuesday, October 20, 2026, 1 page")).toEqual(["Draw cover"]),
    );
    expect(updatePropertyValue).toHaveBeenCalledWith("due-b", "2026-10-20");
    expect(chipsOn("Monday, October 5, 2026, 1 page")).toEqual(["✍️Write intro"]);
    expect(
      screen.getByText("Draw cover is now on Tuesday, October 20, 2026."),
    ).toBeInTheDocument();
  });

  it("starts the dialog from the page's own date", () => {
    render(<Harness />);

    openMenu("Draw cover");
    fireEvent.click(screen.getByRole("menuitem", { name: "Change date…" }));

    expect(screen.getByLabelText("Date")).toHaveValue("2026-10-05");
  });

  it("shows the page on its new day before the save is done, then keeps it there", async () => {
    let finish: () => void = () => undefined;
    updatePropertyValue.mockImplementationOnce(
      (id: string, value: PageProperty["value"]) =>
        new Promise((resolve) => {
          finish = () => resolve({ ...due("b", "2026-10-05"), id, value });
        }),
    );
    render(<Harness />);

    changeDate("Draw cover", "2026-10-20");

    expect(chipsOn("Tuesday, October 20, 2026, 1 page")).toEqual(["Draw cover"]);
    expect(
      within(day("Tuesday, October 20, 2026, 1 page")).getByRole("button", {
        name: "Date options for Draw cover",
      }),
    ).toBeDisabled();

    await act(async () => finish());

    expect(chipsOn("Tuesday, October 20, 2026, 1 page")).toEqual(["Draw cover"]);
    expect(
      within(day("Tuesday, October 20, 2026, 1 page")).getByRole("button", {
        name: "Date options for Draw cover",
      }),
    ).toBeEnabled();
  });

  it("puts the page back and says nothing was changed when saving fails", async () => {
    updatePropertyValue.mockRejectedValueOnce(new Error("offline"));
    render(<Harness />);

    changeDate("Draw cover", "2026-10-20");

    expect(
      await screen.findByText("Couldn't change the date. Nothing was changed."),
    ).toBeInTheDocument();
    expect(chipsOn(OCT_5)).toEqual(["✍️Write intro", "Draw cover"]);
    expect(
      screen.queryByRole("cell", { name: "Tuesday, October 20, 2026, 1 page" }),
    ).toBeNull();
  });

  it("asks for a real date and keeps the dialog open until there is one", () => {
    render(<Harness />);
    openMenu("Draw cover");
    fireEvent.click(screen.getByRole("menuitem", { name: "Change date…" }));
    const dialog = screen.getByRole("dialog", { name: "Change the date of Draw cover" });

    fireEvent.change(within(dialog).getByLabelText("Date"), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(within(dialog).getByRole("alert")).toHaveTextContent("Pick a valid date.");
    expect(within(dialog).getByLabelText("Date")).toBeInvalid();
    expect(updatePropertyValue).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute("open");
  });

  it("closes the dialog without changing anything on Cancel", () => {
    render(<Harness />);
    openMenu("Draw cover");
    fireEvent.click(screen.getByRole("menuitem", { name: "Change date…" }));

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(updatePropertyValue).not.toHaveBeenCalled();
  });

  it("does nothing when the chosen date is the one it already has", () => {
    render(<Harness />);

    changeDate("Draw cover", "2026-10-05");

    expect(updatePropertyValue).not.toHaveBeenCalled();
  });

  it("moves the page into the tray when its date is cleared", async () => {
    render(<Harness />);

    openMenu("Draw cover");
    fireEvent.click(screen.getByRole("menuitem", { name: "Clear date" }));

    await waitFor(() => expect(trayChips()).toContain("Draw cover"));
    expect(updatePropertyValue).toHaveBeenCalledWith("due-b", null);
    expect(chipsOn("Monday, October 5, 2026, 1 page")).toEqual(["✍️Write intro"]);
    expect(screen.getByText("Draw cover no longer has a date.")).toBeInTheDocument();
  });

  it("offers no 'Clear date' for a page that has no date", () => {
    render(<Harness />);

    openMenu("Publish");

    expect(screen.getByRole("menuitem", { name: "Change date…" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Clear date" })).not.toBeInTheDocument();
  });

  it("gives a page from the tray a date, creating the property it lacks", async () => {
    render(<Harness />);

    changeDate("Publish", "2026-10-08");

    await waitFor(() =>
      expect(chipsOn("Thursday, October 8, 2026, 1 page")).toEqual(["Publish"]),
    );
    expect(addProperty).toHaveBeenCalledWith("d", "Due", "date", undefined);
    expect(updatePropertyValue).toHaveBeenCalledWith("new-d", "2026-10-08");
    expect(trayChips()).toEqual(["Notes"]);
  });

  it("replaces a damaged date by saving the new one over it", async () => {
    render(<Harness />);

    changeDate("Notes", "2026-10-09");

    await waitFor(() => expect(chipsOn("Friday, October 9, 2026, 1 page")).toEqual(["Notes"]));
    expect(addProperty).not.toHaveBeenCalled();
    expect(updatePropertyValue).toHaveBeenCalledWith("due-e", "2026-10-09");
  });
});

describe("a day with more than three pages", () => {
  const extra = [
    makePage({ id: "g", title: "Review", order: 6 }),
    makePage({ id: "h", title: "Ship", order: 7 }),
  ];
  const crowded = () => [
    ...initialProperties(),
    due("g", "2026-10-05"),
    due("h", "2026-10-05"),
  ];
  const OCT_5_FOUR = "Monday, October 5, 2026, 4 pages";

  it("shows three chips and the rest behind '+N more'", () => {
    render(<Harness pages={[...PAGES, ...extra]} properties={crowded()} />);

    expect(chipsOn(OCT_5_FOUR)).toEqual(["✍️Write intro", "Draw cover", "Review"]);
    expect(
      within(day(OCT_5_FOUR)).getByRole("button", {
        name: "+1 more on Monday, October 5, 2026",
      }),
    ).toHaveTextContent("+1 more");
  });

  it("shows exactly three pages with no '+N more'", () => {
    render(
      <Harness
        pages={[...PAGES, extra[0]]}
        properties={[...initialProperties(), due("g", "2026-10-05")]}
      />,
    );

    expect(chipsOn("Monday, October 5, 2026, 3 pages")).toHaveLength(3);
    expect(screen.queryByText(/\+\d+ more/)).not.toBeInTheDocument();
  });

  it("lists every page of the day in a dialog", () => {
    render(<Harness pages={[...PAGES, ...extra]} properties={crowded()} />);

    fireEvent.click(screen.getByRole("button", { name: /\+1 more on/ }));

    const dialog = screen.getByRole("dialog", { name: "Pages on Monday, October 5, 2026" });
    expect(
      within(dialog)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["✍️Write intro", "Draw cover", "Review", "Ship"]);
  });

  it("lets a page of the list be given another date", async () => {
    render(<Harness pages={[...PAGES, ...extra]} properties={crowded()} />);
    fireEvent.click(screen.getByRole("button", { name: /\+1 more on/ }));

    changeDate("Ship", "2026-10-21");

    await waitFor(() =>
      expect(chipsOn("Wednesday, October 21, 2026, 1 page")).toEqual(["Ship"]),
    );
    expect(screen.queryByRole("dialog", { name: /Pages on/ })).not.toBeInTheDocument();
    expect(chipsOn("Monday, October 5, 2026, 3 pages")).toHaveLength(3);
    expect(screen.queryByText(/\+\d+ more/)).not.toBeInTheDocument();
  });

  it("closes the list with the Close button", () => {
    render(<Harness pages={[...PAGES, ...extra]} properties={crowded()} />);
    fireEvent.click(screen.getByRole("button", { name: /\+1 more on/ }));

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("accessibility", () => {
  it("has no axe violations", async () => {
    const { container } = render(<Harness />);

    await expectNoA11yViolations(container);
  });

  it("has no axe violations in Arabic", async () => {
    useSettingsStore.setState({ direction: "rtl" });
    const { container } = render(<Harness />);

    await expectNoA11yViolations(container);
  });

  it("has no axe violations with the day list open", async () => {
    const more = [
      makePage({ id: "g", title: "Review", order: 6 }),
      makePage({ id: "h", title: "Ship", order: 7 }),
    ];
    const { container } = render(
      <Harness
        pages={[...PAGES, ...more]}
        properties={[...initialProperties(), due("g", "2026-10-05"), due("h", "2026-10-05")]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /\+1 more on/ }));

    await expectNoA11yViolations(container);
  });

  it("tells screen readers how to drag a chip", () => {
    render(<Harness />);

    const handle = screen.getByRole("button", { name: "Drag Proofread" });
    const instructions = document.getElementById(handle.getAttribute("aria-describedby") ?? "");

    expect(instructions).toHaveTextContent(/press Space or Enter on its drag handle/);
  });
});
