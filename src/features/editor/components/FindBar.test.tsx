import { DndContext } from "@dnd-kit/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { BlockList } from "@/features/editor/components/BlockList";
import { FindBar } from "@/features/editor/components/FindBar";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { useFindInPage } from "@/features/editor/useFindInPage";
import { htmlToFindText } from "@/lib/findInPage";
import { editorHistory, useEditorStore } from "@/stores/useEditorStore";
import { resetFindStore, useFindStore } from "@/stores/useFindStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

const PAGE_ID = "page-1";

function paragraph(html: string, order: number) {
  return makeBlock("paragraph", { html }, { pageId: PAGE_ID, order });
}

function seed(...blocks: Block[]) {
  useEditorStore.setState({
    blocksById: Object.fromEntries(blocks.map((block) => [block.id, block])),
    loadedPageId: PAGE_ID,
  });
}

/** The find bar and the blocks, wired together the way the editor page does it. */
function Page() {
  useFindInPage(PAGE_ID);
  return (
    <>
      <FindBar />
      <BlockList pageId={PAGE_ID} />
    </>
  );
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <EditorFocusProvider>
          <DndContext>
            <Page />
          </DndContext>
        </EditorFocusProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

/** The find bar's `<search>` landmark; found by name because jsdom does not map it to a role. */
function findBar() {
  return screen.queryByLabelText("Find in page");
}

function openFind() {
  act(() => useFindStore.getState().open());
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
}

function textOf(block: Block): string {
  const html = useEditorStore.getState().blocksById[block.id].content.html;
  return typeof html === "string" ? htmlToFindText(html) : "";
}

function marks(container: HTMLElement) {
  return container.querySelectorAll(".find-match");
}

beforeAll(() => {
  // Focusing an editor scrolls its cursor into view, which asks the layout for rectangles that
  // jsdom does not have.
  const noRects = () => [] as unknown as DOMRectList;
  Range.prototype.getClientRects = noRects;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

beforeEach(() => {
  useEditorStore.getState().clear();
  editorHistory.clear();
});
afterEach(() => {
  cleanup();
  resetFindStore();
  useEditorStore.getState().clear();
  editorHistory.clear();
  useSettingsStore.getState().setDirection("ltr");
});

describe("FindBar", () => {
  it("is not on screen until it is opened", () => {
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    expect(findBar()).not.toBeInTheDocument();

    openFind();
    expect(findBar()).toBeInTheDocument();
  });

  it("takes focus when it opens", () => {
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    openFind();
    expect(screen.getByRole("textbox", { name: "Find" })).toHaveFocus();
  });

  it("counts the matches as the query is typed", async () => {
    seed(paragraph("<p>the cat and the cat</p>", 0), paragraph("<p>one more cat</p>", 1));
    renderPage();
    openFind();

    type("Find", "cat");

    expect(await screen.findByText("1 of 3")).toBeInTheDocument();
  });

  it("says when nothing matches, and disables the replace buttons", async () => {
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    openFind();

    type("Find", "zzz");

    expect(await screen.findByText("No results")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replace" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Replace all" })).toBeDisabled();
  });

  it("steps through the matches and wraps around at both ends", async () => {
    seed(paragraph("<p>cat cat</p>", 0), paragraph("<p>cat</p>", 1));
    renderPage();
    openFind();
    type("Find", "cat");
    await screen.findByText("1 of 3");

    const next = screen.getByRole("button", { name: "Next match" });
    const previous = screen.getByRole("button", { name: "Previous match" });

    fireEvent.click(next);
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    fireEvent.click(next);
    fireEvent.click(next);
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    fireEvent.click(previous);
    expect(screen.getByText("3 of 3")).toBeInTheDocument();
  });

  it("moves with Enter and Shift+Enter in the find field", async () => {
    seed(paragraph("<p>cat cat</p>", 0));
    renderPage();
    openFind();
    type("Find", "cat");
    await screen.findByText("1 of 2");

    const field = screen.getByRole("textbox", { name: "Find" });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
  });

  it("narrows the search with Match case and Whole word", async () => {
    seed(paragraph("<p>Cat cat category</p>", 0));
    renderPage();
    openFind();
    type("Find", "cat");
    await screen.findByText("1 of 3");

    const matchCase = screen.getByRole("button", { name: "Match case" });
    expect(matchCase).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(matchCase);
    expect(matchCase).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Whole word" }));
    expect(await screen.findByText("1 of 1")).toBeInTheDocument();
  });

  it("finds Arabic text through diacritics", async () => {
    seed(paragraph("<p>مَدرَسةٌ جميلة</p>", 0));
    renderPage();
    openFind();

    type("Find", "مدرسة");

    expect(await screen.findByText("1 of 1")).toBeInTheDocument();
  });

  it("closes with Escape and gives the cursor back to where it was", async () => {
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    const before = document.createElement("button");
    document.body.append(before);
    before.focus();

    openFind();
    expect(screen.getByRole("textbox", { name: "Find" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Find" }), { key: "Escape" });

    expect(findBar()).not.toBeInTheDocument();
    expect(before).toHaveFocus();
    before.remove();
  });

  it("closes with Escape from any control in the bar, and with the close button", () => {
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    openFind();

    screen.getByRole("button", { name: "Whole word" }).focus();
    fireEvent.keyDown(screen.getByRole("button", { name: "Whole word" }), { key: "Escape" });
    expect(findBar()).not.toBeInTheDocument();

    openFind();
    fireEvent.click(screen.getByRole("button", { name: "Close find" }));
    expect(findBar()).not.toBeInTheDocument();
  });

  it("leaves Escape alone when the cursor is in the page, not in the bar", () => {
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    openFind();
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();

    fireEvent.keyDown(outside, { key: "Escape" });

    expect(findBar()).toBeInTheDocument();
    outside.remove();
  });

  it("clears the highlights when it closes", async () => {
    seed(paragraph("<p>cat</p>", 0));
    const { container } = renderPage();
    openFind();
    type("Find", "cat");
    await waitFor(() => expect(marks(container).length).toBe(1));

    fireEvent.click(screen.getByRole("button", { name: "Close find" }));

    await waitFor(() => expect(marks(container).length).toBe(0));
  });

  it("has no accessibility violations", async () => {
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    openFind();
    type("Find", "cat");
    await screen.findByText("1 of 1");

    await expectNoA11yViolations(screen.getByLabelText("Find in page"));
  });

  it("speaks Arabic when the interface is Arabic", () => {
    useSettingsStore.getState().setDirection("rtl");
    seed(paragraph("<p>cat</p>", 0));
    renderPage();
    openFind();

    expect(screen.getByLabelText("البحث في الصفحة")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "بحث" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "استبدال الكل" })).toBeInTheDocument();
  });
});

describe("highlights in the editors", () => {
  it("marks every match in every block, and the active one differently", async () => {
    seed(paragraph("<p>cat and cat</p>", 0), paragraph("<p>a cat</p>", 1));
    const { container } = renderPage();
    openFind();

    type("Find", "cat");

    await waitFor(() => expect(marks(container).length).toBe(3));
    expect(container.querySelectorAll(".find-match-active")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Next match" }));
    await waitFor(() => {
      const active = container.querySelector(".find-match-active");
      expect(active?.closest("[data-block-id]")).not.toBeNull();
    });
    expect(container.querySelectorAll(".find-match-active")).toHaveLength(1);
  });

  it("does not put the highlights into the stored text", async () => {
    const block = paragraph("<p>cat</p>", 0);
    seed(block);
    const { container } = renderPage();
    openFind();
    type("Find", "cat");
    await waitFor(() => expect(marks(container).length).toBe(1));

    expect(useEditorStore.getState().blocksById[block.id].content.html).toBe("<p>cat</p>");
  });

  it("marks matches in a code block", async () => {
    seed(
      makeBlock(
        "code",
        { code: "const cat = cat + 1", language: "javascript" },
        { pageId: PAGE_ID, order: 0 },
      ),
    );
    const { container } = renderPage();
    openFind();

    type("Find", "cat");

    await waitFor(() => expect(container.querySelectorAll("mark.find-match").length).toBe(2));
    expect(container.querySelectorAll("mark.find-match-active")).toHaveLength(1);
  });
});

describe("replace", () => {
  it("replaces the active match, moves on, and shows the new text in the editor", async () => {
    const block = paragraph("<p>cat cat</p>", 0);
    seed(block);
    const { container } = renderPage();
    openFind();
    type("Find", "cat");
    type("Replace with", "dog");
    await screen.findByText("1 of 2");

    fireEvent.click(screen.getByRole("button", { name: "Replace" }));

    expect(textOf(block)).toBe("dog cat");
    expect(await screen.findByText("1 of 1")).toBeInTheDocument();
    await waitFor(() =>
      expect(container.querySelector(`[data-block-id="${block.id}"]`)).toHaveTextContent(
        "dog cat",
      ),
    );
  });

  it("replaces the active match with Enter in the replace field", async () => {
    const block = paragraph("<p>cat</p>", 0);
    seed(block);
    renderPage();
    openFind();
    type("Find", "cat");
    type("Replace with", "dog");
    await screen.findByText("1 of 1");

    fireEvent.keyDown(screen.getByRole("textbox", { name: "Replace with" }), { key: "Enter" });

    expect(textOf(block)).toBe("dog");
  });

  it("replaces every match, says how many, and the editors follow", async () => {
    const a = paragraph("<p>cat and cat</p>", 0);
    const b = paragraph("<p>a cat</p>", 1);
    seed(a, b);
    const { container } = renderPage();
    openFind();
    type("Find", "cat");
    type("Replace with", "dog");
    await screen.findByText("1 of 3");

    fireEvent.click(screen.getByRole("button", { name: "Replace all" }));

    expect(textOf(a)).toBe("dog and dog");
    expect(textOf(b)).toBe("a dog");
    expect(await screen.findByText("Replaced: 3")).toBeInTheDocument();
    await waitFor(() => {
      expect(container.querySelector(`[data-block-id="${a.id}"]`)).toHaveTextContent(
        "dog and dog",
      );
      expect(container.querySelector(`[data-block-id="${b.id}"]`)).toHaveTextContent("a dog");
    });
  });

  it("undoes a replace-all in one step, and the editors follow", async () => {
    const a = paragraph("<p>cat and cat</p>", 0);
    const b = paragraph("<p>a cat</p>", 1);
    seed(a, b);
    const { container } = renderPage();
    openFind();
    type("Find", "cat");
    type("Replace with", "dog");
    await screen.findByText("1 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Replace all" }));
    await screen.findByText("Replaced: 3");

    await act(async () => {
      await editorHistory.undo();
    });

    expect(textOf(a)).toBe("cat and cat");
    expect(textOf(b)).toBe("a cat");
    await waitFor(() => {
      expect(container.querySelector(`[data-block-id="${a.id}"]`)).toHaveTextContent(
        "cat and cat",
      );
    });
    // The search is still open and finds the restored text again.
    expect(await screen.findByText("1 of 3")).toBeInTheDocument();
  });

  it("keeps the formatting around the replaced text", async () => {
    const block = paragraph("<p>a <strong>cat</strong></p>", 0);
    seed(block);
    renderPage();
    openFind();
    type("Find", "cat");
    type("Replace with", "dog");
    await screen.findByText("1 of 1");

    fireEvent.click(screen.getByRole("button", { name: "Replace all" }));

    expect(useEditorStore.getState().blocksById[block.id].content.html).toBe(
      "<p>a <strong>dog</strong></p>",
    );
  });
});
