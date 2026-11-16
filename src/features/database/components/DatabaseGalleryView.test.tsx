import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type ComponentProps } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { DatabaseGalleryView } from "@/features/database/components/DatabaseGalleryView";
import { deriveTableColumns } from "@/features/database/tableUtils";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage, makeProperty } from "@/test/fixtures";
import type { PageProperty } from "@/types/entities";

const PAGES = [
  makePage({ id: "a", title: "Write intro", icon: "✍️", cover: "mint", order: 0 }),
  makePage({ id: "b", title: "Draw cover", order: 1 }),
  makePage({ id: "c", title: "", order: 2 }),
];

const prop = (
  pageId: string,
  key: string,
  type: PageProperty["type"],
  value: PageProperty["value"],
): PageProperty => makeProperty({ id: `${key}-${pageId}`, pageId, key, type, value });

const PROPERTIES = [
  prop("a", "Owner", "text", "Sara"),
  prop("a", "Points", "number", 8),
  prop("a", "Status", "select", "Draft"),
  prop("a", "Due", "date", "2026-11-01"),
  prop("b", "Owner", "text", "Lee"),
  prop("b", "Points", "number", 3),
  prop("c", "Points", "number", 5),
];

const onSettingsChange = vi.fn();
const onAddPage = vi.fn();

type GalleryProps = Partial<ComponentProps<typeof DatabaseGalleryView>>;

function Harness(overrides: GalleryProps) {
  const properties = overrides.properties ?? PROPERTIES;
  return (
    <MemoryRouter>
      <ToastProvider>
        <DatabaseGalleryView
          pages={PAGES}
          properties={properties}
          columns={deriveTableColumns(properties)}
          filters={[]}
          sort={null}
          visibleProperties={[]}
          onSettingsChange={onSettingsChange}
          onAddPage={onAddPage}
          {...overrides}
        />
      </ToastProvider>
    </MemoryRouter>
  );
}

const cardLinks = () =>
  within(screen.getByRole("list", { name: "Pages as cards" })).getAllByRole("link");
const cardTitles = () => cardLinks().map((link) => link.textContent);
const openMenu = () =>
  fireEvent.keyDown(screen.getByRole("button", { name: "Card properties" }), { key: "Enter" });

beforeEach(() => {
  onSettingsChange.mockReset();
  onAddPage.mockReset();
  onAddPage.mockResolvedValue(undefined);
  useSettingsStore.setState({ direction: "ltr" });
});
afterEach(cleanup);

describe("cards", () => {
  it("shows every row as a card that links to its page", () => {
    render(<Harness />);

    const links = cardLinks();
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAttribute("href", `/w/${PAGES[0].workspaceId}/p/a`);
    expect(links[1]).toHaveAttribute("href", `/w/${PAGES[1].workspaceId}/p/b`);
  });

  it("follows page order and names a page with no title", () => {
    render(<Harness />);

    expect(cardTitles()).toEqual(["✍️Write intro", "Draw cover", "Untitled"]);
  });

  it("draws a cover only for a page that has one", () => {
    render(<Harness />);

    const [withCover, withoutCover] = cardLinks();
    const covers = (link: HTMLElement) => link.querySelectorAll('[aria-hidden="true"]');
    // The icon is aria-hidden too, so a cover is the aria-hidden element with a background.
    const coverOf = (link: HTMLElement) =>
      [...covers(link)].filter((element) =>
        element.getAttribute("style")?.includes("gradient"),
      );
    expect(coverOf(withCover)).toHaveLength(1);
    expect(coverOf(withoutCover)).toHaveLength(0);
  });

  it("shows no properties until some are chosen", () => {
    render(<Harness />);

    expect(screen.queryByText("Owner: Sara")).not.toBeInTheDocument();
  });

  it("shows the chosen properties in the order they were chosen, and skips empty ones", () => {
    render(<Harness visibleProperties={["Points", "Owner"]} />);

    const [first, second, third] = cardLinks();
    expect(within(first).getByText("Points: 8")).toBeInTheDocument();
    expect(within(first).getByText("Owner: Sara")).toBeInTheDocument();
    expect(second.textContent).toContain("Points: 3Owner: Lee");
    // Page c has no Owner, so only its Points show.
    expect(within(third).getByText("Points: 5")).toBeInTheDocument();
    expect(within(third).queryByText(/Owner/)).not.toBeInTheDocument();
  });

  it("shows at most three properties even if more are stored", () => {
    render(<Harness visibleProperties={["Owner", "Points", "Status", "Due"]} />);

    const [first] = cardLinks();
    expect(within(first).getByText("Status: Draft")).toBeInTheDocument();
    expect(within(first).queryByText(/Due/)).not.toBeInTheDocument();
  });

  it("ignores a stored property that is no longer a column", () => {
    render(<Harness visibleProperties={["Gone", "Owner"]} />);

    expect(screen.getByText("Owner: Sara")).toBeInTheDocument();
  });

  it("keeps the cards in page order for the keyboard, one link per card", () => {
    render(<Harness />);

    // Links are focusable in document order, so the order above is the Tab order.
    for (const link of cardLinks()) expect(link).not.toHaveAttribute("tabindex", "-1");
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toContain(
      "New page",
    );
  });
});

describe("filters and sort", () => {
  it("shows only the rows that match the view's filters", () => {
    render(
      <Harness filters={[{ id: "f", key: "__title", operator: "contains", value: "cover" }]} />,
    );

    expect(cardTitles()).toEqual(["Draw cover"]);
  });

  it("sorts the cards by a property, ascending or descending", () => {
    const { rerender } = render(<Harness sort={{ key: "Points", direction: "asc" }} />);
    expect(cardTitles()).toEqual(["Draw cover", "Untitled", "✍️Write intro"]);

    rerender(<Harness sort={{ key: "Points", direction: "desc" }} />);
    expect(cardTitles()).toEqual(["✍️Write intro", "Untitled", "Draw cover"]);
  });

  it("ignores a sort on a property that is gone", () => {
    render(<Harness sort={{ key: "Gone", direction: "asc" }} />);

    expect(cardTitles()).toEqual(["✍️Write intro", "Draw cover", "Untitled"]);
  });

  it("saves a new sort in the view", () => {
    render(<Harness />);

    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "Points" } });

    expect(onSettingsChange).toHaveBeenCalledWith({
      sort: { key: "Points", direction: "asc" },
    });
  });

  it("says when the filters hide every row, and clears them", () => {
    render(
      <Harness filters={[{ id: "f", key: "__title", operator: "contains", value: "zzz" }]} />,
    );

    expect(screen.getByText("No rows match these filters.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onSettingsChange).toHaveBeenCalledWith({ filters: [] });
  });
});

describe("card properties menu", () => {
  it("lists every property and switches one on, keeping the menu open", () => {
    render(<Harness visibleProperties={["Owner"]} />);

    openMenu();
    expect(screen.getByRole("menuitemcheckbox", { name: "Owner" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Points" }));

    expect(onSettingsChange).toHaveBeenCalledWith({ visibleProperties: ["Owner", "Points"] });
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("switches one off", () => {
    render(<Harness visibleProperties={["Owner", "Points"]} />);

    openMenu();
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Owner" }));

    expect(onSettingsChange).toHaveBeenCalledWith({ visibleProperties: ["Points"] });
  });

  it("explains the limit and will not switch on a fourth property", () => {
    render(<Harness visibleProperties={["Owner", "Points", "Status"]} />);

    openMenu();
    expect(screen.getByText("Up to 3 properties")).toBeInTheDocument();
    const fourth = screen.getByRole("menuitemcheckbox", { name: "Due" });
    expect(fourth).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(fourth);
    expect(onSettingsChange).not.toHaveBeenCalled();
    // A full card can still lose one.
    expect(screen.getByRole("menuitemcheckbox", { name: "Owner" })).not.toHaveAttribute(
      "aria-disabled",
    );
  });
});

describe("adding and empty states", () => {
  it("asks for a first page when the database has none", () => {
    render(<Harness pages={[]} properties={[]} />);

    expect(screen.getByText("No sub-pages yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New page" }));
    expect(onAddPage).toHaveBeenCalledTimes(1);
  });

  it("adds a page from the last tile, one at a time", async () => {
    let finish: () => void = () => {};
    onAddPage.mockReturnValue(
      new Promise<undefined>((resolve) => (finish = () => resolve(undefined))),
    );
    render(<Harness />);

    const tile = screen.getByRole("button", { name: "New page" });
    fireEvent.click(tile);
    expect(tile).toBeDisabled();
    fireEvent.click(tile);
    expect(onAddPage).toHaveBeenCalledTimes(1);

    finish();
    await waitFor(() => expect(tile).toBeEnabled());
  });

  it("says so when the page could not be added", async () => {
    onAddPage.mockRejectedValue(new Error("offline"));
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "New page" }));

    expect(await screen.findByText("Couldn't add the page. Try again.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New page" })).toBeEnabled();
  });
});

describe("Arabic", () => {
  it("is written in Arabic and keeps the cards as links", () => {
    useSettingsStore.setState({ direction: "rtl" });
    render(<Harness visibleProperties={["Owner"]} />);

    expect(screen.getByRole("list", { name: "الصفحات كبطاقات" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "خصائص البطاقة" })).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });
});

describe("accessibility", () => {
  it("has no axe violations", async () => {
    const { container } = render(<Harness visibleProperties={["Owner", "Points"]} />);

    await expectNoA11yViolations(container);
  });

  it("has no axe violations in Arabic", async () => {
    useSettingsStore.setState({ direction: "rtl" });
    const { container } = render(<Harness visibleProperties={["Owner", "Points"]} />);

    await expectNoA11yViolations(container);
  });

  it("has no axe violations when the filters hide every row", async () => {
    const { container } = render(
      <Harness filters={[{ id: "f", key: "__title", operator: "contains", value: "zzz" }]} />,
    );

    await expectNoA11yViolations(container);
  });
});
