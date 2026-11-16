import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import * as pagesApi from "@/api/pages";
import { PageAliases } from "@/features/pages/components/PageAliases";
import { MAX_ALIAS_LENGTH } from "@/lib/aliases";
import { usePageStore } from "@/stores/usePageStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";

afterEach(() => {
  cleanup();
  usePageStore.setState({ pagesById: {} });
  useSettingsStore.getState().setDirection("ltr");
});

function Harness({ pageId }: { pageId: string }) {
  const page = usePageStore((s) => s.pagesById[pageId]);
  return page ? <PageAliases page={page} /> : null;
}

async function renderFor(aliases: string[] = []) {
  const page = await pagesApi.createPage({
    workspaceId: "default",
    parentId: null,
    title: "JavaScript",
  });
  const saved = aliases.length > 0 ? await pagesApi.setPageAliases(page.id, aliases) : page;
  usePageStore.setState({ pagesById: { [page.id]: saved } });
  const view = render(<Harness pageId={page.id} />);
  return { id: page.id, ...view };
}

function storedAliases(id: string) {
  return usePageStore.getState().pagesById[id]?.aliases;
}

async function addAlias(text: string) {
  fireEvent.click(screen.getByRole("button", { name: "Alias" }));
  const input = screen.getByRole("textbox", { name: "Add an alias…" });
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: "Enter" });
  return input;
}

describe("PageAliases", () => {
  it("shows only the add button for a page with no aliases", async () => {
    await renderFor();

    expect(screen.getByRole("button", { name: "Alias" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("adds an alias on Enter, trimmed, and keeps the field open for the next one", async () => {
    const { id } = await renderFor();
    const input = await addAlias("  JS  ");

    await waitFor(() => expect(storedAliases(id)).toEqual(["JS"]));
    expect(screen.getByText("JS")).toBeInTheDocument();
    expect(input).toHaveValue("");
    expect(input).toBeInTheDocument();
  });

  it("removes an alias from its button", async () => {
    const { id } = await renderFor(["JS", "ECMAScript"]);

    fireEvent.click(screen.getByRole("button", { name: "Remove alias JS" }));

    await waitFor(() => expect(storedAliases(id)).toEqual(["ECMAScript"]));
  });

  it("removes the last alias with Backspace in an empty field", async () => {
    const { id } = await renderFor(["JS", "ECMAScript"]);
    fireEvent.click(screen.getByRole("button", { name: "Alias" }));

    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Backspace" });

    await waitFor(() => expect(storedAliases(id)).toEqual(["JS"]));
  });

  it("does not remove anything with Backspace while text is being typed", async () => {
    const { id } = await renderFor(["JS"]);
    fireEvent.click(screen.getByRole("button", { name: "Alias" }));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "x" } });

    fireEvent.keyDown(input, { key: "Backspace" });

    expect(storedAliases(id)).toEqual(["JS"]);
  });

  it("says why a duplicate is refused, ties the message to the field and saves nothing", async () => {
    const { id } = await renderFor(["JS"]);
    const input = await addAlias("js");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This page already has that name.",
    );
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("This page already has that name.");
    expect(storedAliases(id)).toEqual(["JS"]);
  });

  it("refuses the page's own title", async () => {
    await renderFor();
    await addAlias("javascript");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This page already has that name.",
    );
  });

  it("refuses an alias over the length limit", async () => {
    const { id } = await renderFor();
    await addAlias("a".repeat(MAX_ALIAS_LENGTH + 1));

    expect(await screen.findByRole("alert")).toHaveTextContent("at most 80 characters");
    expect(storedAliases(id)).toBeUndefined();
  });

  it("refuses an eleventh alias", async () => {
    await renderFor(Array.from({ length: 10 }, (_, i) => `alias ${i}`));
    await addAlias("one more");

    expect(await screen.findByRole("alert")).toHaveTextContent("at most 10 aliases");
  });

  it("clears the message when typing again", async () => {
    await renderFor(["JS"]);
    const input = await addAlias("js");
    await screen.findByRole("alert");

    fireEvent.change(input, { target: { value: "jsx" } });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("closes on Escape without saving what was typed", async () => {
    const { id } = await renderFor();
    fireEvent.click(screen.getByRole("button", { name: "Alias" }));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "draft" } });

    fireEvent.keyDown(input, { key: "Escape" });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(storedAliases(id)).toBeUndefined();
  });

  it("saves a valid alias when the field loses focus", async () => {
    const { id } = await renderFor();
    fireEvent.click(screen.getByRole("button", { name: "Alias" }));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "JS" } });

    fireEvent.blur(input);

    await waitFor(() => expect(storedAliases(id)).toEqual(["JS"]));
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("labels the list and the remove buttons in Arabic", async () => {
    useSettingsStore.getState().setDirection("rtl");
    await renderFor(["مدرسة"]);

    expect(screen.getByRole("list", { name: "الأسماء البديلة" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "إزالة الاسم البديل مدرسة" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اسم بديل" })).toBeInTheDocument();
  });

  it("has no accessibility violations, with aliases and with the field open", async () => {
    const { container } = await renderFor(["JS"]);
    await expectNoA11yViolations(container);

    fireEvent.click(screen.getByRole("button", { name: "Alias" }));
    await expectNoA11yViolations(container);
  });
});
