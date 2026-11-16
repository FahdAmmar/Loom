import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { RelationInput } from "@/features/pages/components/RelationInput";
import { usePageStore } from "@/stores/usePageStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage, makeProperty } from "@/test/fixtures";
import type { PageProperty } from "@/types/entities";

const row = makePage({ id: "row", title: "Task" });
const alpha = makePage({ id: "alpha", title: "Alpha", icon: "🅰️" });
const beta = makePage({ id: "beta", title: "Beta" });
const untitled = makePage({ id: "untitled", title: "" });

// jsdom has no <dialog> modal support; a minimal stand-in keeps the open state observable.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  usePageStore.setState({
    pagesById: Object.fromEntries([row, alpha, beta, untitled].map((p) => [p.id, p])),
    hasLoaded: true,
  });
});

afterEach(() => {
  cleanup();
  usePageStore.setState({ pagesById: {}, hasLoaded: false });
});

function setup(value: PageProperty["value"]) {
  const onChange = vi.fn();
  const property = makeProperty({ pageId: "row", key: "Project", type: "relation", value });
  const view = render(
    <MemoryRouter>
      <RelationInput property={property} onChange={onChange} />
    </MemoryRouter>,
  );
  return { onChange, ...view };
}

function openPicker() {
  fireEvent.click(screen.getByRole("button", { name: "Choose pages for Project" }));
  return screen.getByRole("dialog", { name: "Choose pages for Project" });
}

describe("RelationInput", () => {
  it("shows an empty relation as a button to pick pages", () => {
    setup(null);
    expect(screen.getByRole("button", { name: "Choose pages for Project" })).toHaveTextContent(
      "Empty",
    );
  });

  it("shows each page as a chip that links to it, in the order they were picked", () => {
    setup(["beta", "alpha", "untitled"]);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Beta", "🅰️Alpha", "Untitled"]);
    expect(links[0]).toHaveAttribute("href", `/w/${beta.workspaceId}/p/beta`);
  });

  it("shows a page in the trash or gone as an unavailable chip that can still be removed", () => {
    const { onChange } = setup(["alpha", "gone"]);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Page not available")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove the unavailable page" }));
    expect(onChange).toHaveBeenCalledWith(["alpha"]);
  });

  it("does not call a page unavailable before the page list has loaded", () => {
    usePageStore.setState({ pagesById: {}, hasLoaded: false });
    setup(["alpha"]);
    expect(screen.queryByText("Page not available")).not.toBeInTheDocument();
  });

  it("removes a page with the chip's button, and stores null when none is left", () => {
    const { onChange } = setup(["alpha"]);
    fireEvent.click(screen.getByRole("button", { name: "Remove Alpha" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("never offers the row's own page, and lists the others", () => {
    setup(null);
    const names = within(openPicker())
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(names).toEqual(["🅰️Alpha", "Beta", "Untitled"]);
  });

  it("adds a page by clicking it, keeping the pages already chosen", () => {
    const { onChange } = setup(["alpha", "gone"]);
    fireEvent.click(within(openPicker()).getByRole("option", { name: "Beta" }));
    expect(onChange).toHaveBeenCalledWith(["alpha", "gone", "beta"]);
  });

  it("marks the chosen pages and takes one out when it is clicked again", () => {
    const { onChange } = setup(["alpha"]);
    const dialog = openPicker();
    expect(within(dialog).getByRole("option", { name: /Alpha/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.click(within(dialog).getByRole("option", { name: /Alpha/ }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("narrows the list as you type, and says when nothing matches", () => {
    setup(null);
    const dialog = openPicker();
    const search = within(dialog).getByRole("combobox", { name: "Search pages" });

    fireEvent.change(search, { target: { value: "alp" } });
    expect(within(dialog).getAllByRole("option")).toHaveLength(1);

    fireEvent.change(search, { target: { value: "zzz" } });
    expect(within(dialog).queryAllByRole("option")).toHaveLength(0);
    expect(within(dialog).getByText("No pages match")).toBeInTheDocument();
  });

  it("is driven from the keyboard: arrows move, Enter picks", () => {
    const { onChange } = setup(null);
    const search = within(openPicker()).getByRole("combobox", { name: "Search pages" });

    fireEvent.keyDown(search, { key: "ArrowDown" });
    const active = search.getAttribute("aria-activedescendant");
    expect(document.getElementById(active ?? "")).toHaveAttribute("role", "option");

    fireEvent.keyDown(search, { key: "Enter" });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toHaveLength(1);

    fireEvent.keyDown(search, { key: "ArrowUp" });
    fireEvent.keyDown(search, { key: "ArrowUp" });
    expect(search.getAttribute("aria-activedescendant")).toMatch(/-0$/);
  });

  it("stops adding at the limit and says so", () => {
    const ids = Array.from({ length: 100 }, (_, i) => `page-${i}`);
    const { onChange } = setup(ids);
    const dialog = openPicker();
    expect(within(dialog).getByRole("status")).toHaveTextContent("100 pages at most");
    fireEvent.click(within(dialog).getByRole("option", { name: "Beta" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("has no accessibility violations, closed or with the picker open", async () => {
    const { container } = setup(["alpha", "gone"]);
    await expectNoA11yViolations(container);
    const dialog = openPicker();
    await expectNoA11yViolations(dialog);
  });
});
