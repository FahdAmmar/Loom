import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import * as pagesApi from "@/api/pages";
import * as propertiesApi from "@/api/pageProperties";
import { PageProperties } from "@/features/pages/components/PageProperties";
import { usePageStore } from "@/stores/usePageStore";

const PAGE_ID = "properties-page";

// jsdom has no <dialog> modal support; a minimal stand-in keeps the open state observable.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

afterEach(() => {
  cleanup();
  usePageStore.setState({ pagesById: {}, hasLoaded: false });
});

async function addThroughTheForm(name: string, type: string, options?: string) {
  render(<PageProperties pageId={PAGE_ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "Add a property" }));
  fireEvent.change(screen.getByPlaceholderText("Property name"), { target: { value: name } });
  fireEvent.change(screen.getByRole("combobox"), { target: { value: type } });
  if (options !== undefined) {
    fireEvent.change(screen.getByRole("textbox", { name: "Options, separated by commas" }), {
      target: { value: options },
    });
  }
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
}

describe("PageProperties — multi-select and URL", () => {
  it("offers both new types in the type list", async () => {
    render(<PageProperties pageId={PAGE_ID} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a property" }));
    const labels = screen.getAllByRole("option").map((option) => option.textContent);
    expect(labels).toEqual(
      expect.arrayContaining(["Select", "Multi-select", "URL", "Checkbox"]),
    );
  });

  it("adds a multi-select with its own options, and lets them be edited", async () => {
    await addThroughTheForm("Tags", "multiSelect", "Work, Home");

    expect(await screen.findByRole("button", { name: "Choices for Tags" })).toBeInTheDocument();
    const [stored] = await propertiesApi.getPropertiesForPage(PAGE_ID);
    expect(stored).toMatchObject({
      type: "multiSelect",
      options: ["Work", "Home"],
      value: null,
    });
    expect(screen.getByRole("button", { name: "Edit options for Tags" })).toBeInTheDocument();
  });

  it("saves the choices made in the menu", async () => {
    await addThroughTheForm("Labels", "multiSelect", "Work, Home");
    fireEvent.keyDown(await screen.findByRole("button", { name: "Choices for Labels" }), {
      key: "ArrowDown",
    });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Home" }));

    await waitFor(async () => {
      const stored = (await propertiesApi.getPropertiesForPage(PAGE_ID)).find(
        (p) => p.key === "Labels",
      );
      expect(stored?.value).toEqual(["Home"]);
    });
  });

  it("adds a URL property with no options field, and saves a typed address", async () => {
    await addThroughTheForm("Website", "url");
    const field = await screen.findByRole("textbox", { name: "Website" });
    expect(screen.queryByRole("button", { name: "Edit options for Website" })).toBeNull();

    fireEvent.change(field, { target: { value: "example.com" } });
    fireEvent.blur(field);

    expect(await screen.findByRole("link", { name: "Open example.com" })).toHaveAttribute(
      "href",
      "https://example.com/",
    );
    await waitFor(async () => {
      const stored = (await propertiesApi.getPropertiesForPage(PAGE_ID)).find(
        (p) => p.key === "Website",
      );
      expect(stored?.value).toBe("https://example.com/");
    });
  });
});

describe("PageProperties — relation", () => {
  it("adds a relation, links a page from the picker and keeps it", async () => {
    const target = await pagesApi.createPage({
      workspaceId: "default",
      parentId: null,
      title: "Roadmap",
    });
    usePageStore.setState({ pagesById: { [target.id]: target }, hasLoaded: true });

    render(
      <MemoryRouter>
        <PageProperties pageId={PAGE_ID} />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Add a property" }));
    fireEvent.change(screen.getByPlaceholderText("Property name"), {
      target: { value: "Project" },
    });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "relation" } });
    expect(screen.queryByRole("textbox", { name: /Options/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    fireEvent.click(await screen.findByRole("button", { name: "Choose pages for Project" }));
    fireEvent.click(screen.getByRole("option", { name: "Roadmap" }));

    expect(await screen.findByRole("link", { name: "Roadmap" })).toBeInTheDocument();
    await waitFor(async () => {
      const stored = (await propertiesApi.getPropertiesForPage(PAGE_ID)).find(
        (p) => p.key === "Project",
      );
      expect(stored?.value).toEqual([target.id]);
    });
  });
});
