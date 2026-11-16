import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import type { BlockTextEditorProps } from "@/features/editor/components/BlockTextEditor";
import { LazyBlockText } from "@/features/editor/components/LazyBlockText";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { useEditorFocus } from "@/features/editor/useEditorFocus";
import { resetFindStore, useFindStore } from "@/stores/useFindStore";

const BLOCK_ID = "block-1";
const CHIP =
  '<span data-page-link="" data-page-id="page-9" class="page-link-chip">↗ Roadmap</span>';

let focusBlock: (id: string) => void = () => {};

function FocusProbe() {
  focusBlock = useEditorFocus().focus;
  return null;
}

function LocationProbe() {
  const { pathname, search } = useLocation();
  return (
    <>
      <output data-testid="path">{pathname}</output>
      <output data-testid="search">{search}</output>
    </>
  );
}

function blockProps(overrides: Partial<BlockTextEditorProps> = {}): BlockTextEditorProps {
  return {
    blockId: BLOCK_ID,
    html: "<p>Hello world</p>",
    onChange: vi.fn(),
    onEnter: vi.fn(),
    onBackspaceEmpty: vi.fn(),
    onArrowUp: vi.fn(),
    onArrowDown: vi.fn(),
    onSlashStateChange: vi.fn(),
    onSlashKeyDown: vi.fn(() => false),
    ...overrides,
  };
}

function tree(props: BlockTextEditorProps) {
  return (
    <MemoryRouter initialEntries={["/start"]}>
      <ToastProvider>
        <EditorFocusProvider>
          <FocusProbe />
          <LocationProbe />
          <LazyBlockText {...props} />
        </EditorFocusProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

function renderBlock(overrides: Partial<BlockTextEditorProps> = {}) {
  const utils = render(tree(blockProps(overrides)));
  return {
    ...utils,
    rerenderWith: (next: Partial<BlockTextEditorProps>) =>
      utils.rerender(tree(blockProps(next))),
  };
}

const editors = (container: HTMLElement) => container.querySelectorAll(".ProseMirror");
const staticText = () => screen.getByRole("textbox");
const staticTextIn = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(".block-text-static") as HTMLElement;

/** The first block named holds the current match. */
function showMatchesIn(...blockIds: string[]) {
  act(() =>
    useFindStore
      .getState()
      .setMatches(blockIds.map((blockId) => ({ blockId, occurrence: 0, start: 6, end: 11 }))),
  );
}

beforeAll(() => {
  // Placing a caret asks the document which element is at a point, which jsdom cannot answer;
  // "nothing" is a valid answer (a click beside the text).
  document.elementFromPoint = () => null;
  const noRects = () => [] as unknown as DOMRectList;
  Range.prototype.getClientRects = noRects;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

beforeEach(() => resetFindStore());
afterEach(() => {
  cleanup();
  resetFindStore();
  vi.unstubAllGlobals();
});

describe("a block that has not been edited", () => {
  it("is drawn as text, without an editor", () => {
    const { container } = renderBlock();

    expect(staticText()).toHaveTextContent("Hello world");
    expect(editors(container)).toHaveLength(0);
    expect(container.querySelector("[contenteditable]")).toBeNull();
  });

  it("shows its placeholder, and names itself by it, only while it is empty", () => {
    const empty = renderBlock({ html: "", placeholder: "Type something" });
    expect(screen.getByText("Type something")).toBeInTheDocument();
    expect(staticText()).toHaveAccessibleName("Type something");
    empty.unmount();

    renderBlock({ html: "<p>Written</p>", placeholder: "Type something" });
    expect(screen.queryByText("Type something")).not.toBeInTheDocument();
  });

  it("shows the placeholder of a block that was emptied, as static text and as an editor", () => {
    // Deleting all the text of a block stores `<p></p>`, which is not the empty string.
    const { container } = renderBlock({ html: "<p></p>", placeholder: "Type something" });
    expect(screen.getByText("Type something")).toBeInTheDocument();

    fireEvent.click(staticText());

    expect(editors(container)).toHaveLength(1);
    expect(screen.getByText("Type something")).toBeInTheDocument();
  });

  it("follows a change made from outside (find and replace) without an editor", () => {
    const { container, rerenderWith } = renderBlock();

    rerenderWith({ html: "<p>Hello there</p>" });

    expect(staticText()).toHaveTextContent("Hello there");
    expect(editors(container)).toHaveLength(0);
  });
});

describe("turning a block into an editor", () => {
  it("happens on a click, and the editor has focus at once", () => {
    const { container } = renderBlock();

    fireEvent.click(staticText());

    expect(editors(container)).toHaveLength(1);
    expect(container.querySelector(".ProseMirror")).toHaveFocus();
    expect(container.querySelector(".ProseMirror")).toHaveTextContent("Hello world");
  });

  it("happens when the text is reached with the keyboard", () => {
    const { container } = renderBlock();

    // The browser decides "keyboard focus" from the last input; tabbing there is a key press.
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => staticText().focus());

    expect(editors(container)).toHaveLength(1);
    expect(container.querySelector(".ProseMirror")).toHaveFocus();
  });

  it("happens on Enter and on Space", () => {
    for (const key of ["Enter", " "]) {
      const { container, unmount } = renderBlock();
      fireEvent.keyDown(staticText(), { key });
      expect(editors(container)).toHaveLength(1);
      unmount();
    }
  });

  it("does not happen when the click ends a selection of the text", () => {
    const { container } = renderBlock();
    window.getSelection()?.selectAllChildren(staticText());

    fireEvent.click(staticText());

    expect(editors(container)).toHaveLength(0);
    window.getSelection()?.removeAllRanges();
  });

  it("keeps the same accessible element (role, level, name and direction)", () => {
    const cases: Array<Partial<BlockTextEditorProps>> = [
      { html: "<p>Title</p>", blockType: "heading2" },
      { html: "", blockType: "heading1", placeholder: "Heading 1" },
      { html: "<p>مرحبا</p>" },
      { html: "", placeholder: "Write here" },
    ];
    for (const overrides of cases) {
      const { container, unmount } = renderBlock(overrides);
      const before = staticTextIn(container)
        .getAttributeNames()
        .filter((n) => n.startsWith("aria-"));
      const snapshot = (element: Element) => ({
        role: element.getAttribute("role"),
        level: element.getAttribute("aria-level"),
        label: element.getAttribute("aria-label"),
        dir: element.getAttribute("dir"),
        text: element.textContent,
      });
      const staticSnapshot = snapshot(staticTextIn(container));

      fireEvent.click(staticTextIn(container));

      const editor = container.querySelector(".ProseMirror") as Element;
      expect(snapshot(editor)).toEqual(staticSnapshot);
      expect(editor.getAttributeNames().filter((n) => n.startsWith("aria-"))).toEqual(before);
      unmount();
    }
  });

  it("keeps working when the click was beside the text and no caret position exists", () => {
    const { container } = renderBlock();

    fireEvent.click(staticText(), { clientX: 5000, clientY: 5000 });

    expect(container.querySelector(".ProseMirror")).toHaveFocus();
  });
});

describe("a wikilink chip in static text", () => {
  it("opens its page and does not start editing", () => {
    const { container } = renderBlock({ html: `<p>See ${CHIP}</p>` });

    fireEvent.click(screen.getByText("↗ Roadmap"));

    expect(screen.getByTestId("path")).toHaveTextContent("/w/default/p/page-9");
    expect(editors(container)).toHaveLength(0);
  });
});

describe("a wikilink chip that points at a heading, in static text", () => {
  const HEADING_CHIP =
    '<span data-page-link="" data-page-id="page-9" data-target-block="block-7" data-heading="Q4 goals" class="page-link-chip">↗ Roadmap › Q4 goals</span>';

  it("opens the page with the heading's block in the address", () => {
    const { container } = renderBlock({ html: `<p>See ${HEADING_CHIP}</p>` });

    fireEvent.click(screen.getByText("↗ Roadmap › Q4 goals"));

    expect(screen.getByTestId("path")).toHaveTextContent("/w/default/p/page-9");
    expect(screen.getByTestId("search")).toHaveTextContent("?block=block-7");
    expect(editors(container)).toHaveLength(0);
  });

  it("opens the page alone for a chip without a heading", () => {
    renderBlock({ html: `<p>See ${CHIP}</p>` });

    fireEvent.click(screen.getByText("↗ Roadmap"));

    expect(screen.getByTestId("search")).toBeEmptyDOMElement();
  });
});

describe("focusing a block by id (Enter, arrows, “continue writing”)", () => {
  it("mounts the editor of a block that never had one, and focuses it", () => {
    const { container } = renderBlock();

    act(() => focusBlock(BLOCK_ID));

    expect(editors(container)).toHaveLength(1);
    expect(container.querySelector(".ProseMirror")).toHaveFocus();
  });

  it("focuses the editor that is already there", () => {
    const { container } = renderBlock();
    act(() => focusBlock(BLOCK_ID));
    const editor = container.querySelector<HTMLElement>(".ProseMirror");
    act(() => editor?.blur());
    expect(editor).not.toHaveFocus();

    act(() => focusBlock(BLOCK_ID));

    expect(container.querySelector(".ProseMirror")).toBe(editor);
    expect(editor).toHaveFocus();
  });

  it("does nothing for a block that is not on the page", () => {
    const { container } = renderBlock();

    act(() => focusBlock("somewhere-else"));

    expect(editors(container)).toHaveLength(0);
  });

  it("stops answering for the block once its editor has taken over", () => {
    const { container } = renderBlock();
    act(() => focusBlock(BLOCK_ID));
    act(() => focusBlock(BLOCK_ID));

    expect(editors(container)).toHaveLength(1);
  });
});

describe("find in page", () => {
  it("mounts the editor of a block that has a match, without taking focus", () => {
    const { container } = renderBlock();
    const outside = document.createElement("input");
    document.body.append(outside);
    outside.focus();

    showMatchesIn(BLOCK_ID);

    expect(editors(container)).toHaveLength(1);
    expect(container.querySelectorAll(".find-match")).toHaveLength(1);
    expect(outside).toHaveFocus();
    outside.remove();
  });

  it("leaves a block without a match alone", () => {
    const { container } = renderBlock();

    showMatchesIn("another-block");

    expect(editors(container)).toHaveLength(0);
  });

  it("keeps the editor when the search is cleared", () => {
    const { container } = renderBlock();
    showMatchesIn(BLOCK_ID);

    act(() => useFindStore.getState().setMatches([]));

    expect(editors(container)).toHaveLength(1);
  });

  describe("with a browser that reports what is on screen", () => {
    type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;
    let observed: Element[];
    let report: Callback;

    beforeEach(() => {
      observed = [];
      class FakeIntersectionObserver {
        constructor(callback: Callback) {
          report = callback;
        }
        observe = (element: Element) => void observed.push(element);
        disconnect = () => {};
      }
      vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
    });

    it("watches nothing while there is no search", () => {
      renderBlock();
      expect(observed).toHaveLength(0);
    });

    it("waits for a block with a match to come near the screen", () => {
      const { container } = renderBlock();
      showMatchesIn("another-block", BLOCK_ID);
      expect(observed).toHaveLength(1);
      expect(editors(container)).toHaveLength(0);

      act(() => report([{ isIntersecting: true }]));

      expect(editors(container)).toHaveLength(1);
    });

    it("does not wait for the block of the current match, which the page scrolls to", () => {
      const { container } = renderBlock();

      showMatchesIn(BLOCK_ID, "another-block");

      expect(editors(container)).toHaveLength(1);
    });
  });
});
