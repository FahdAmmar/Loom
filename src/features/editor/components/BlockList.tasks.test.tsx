import { DndContext } from "@dnd-kit/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { BlockList } from "@/features/editor/components/BlockList";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { useEditorStore } from "@/stores/useEditorStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

const PAGE_ID = "page-1";

function seed(...blocks: Block[]) {
  useEditorStore.setState({ blocksById: Object.fromEntries(blocks.map((b) => [b.id, b])) });
}

function renderList() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <EditorFocusProvider>
          <DndContext>
            <BlockList pageId={PAGE_ID} />
          </DndContext>
        </EditorFocusProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

function contentOf(id: string) {
  return useEditorStore.getState().blocksById[id].content;
}

beforeEach(() => useEditorStore.getState().clear());
afterEach(() => {
  cleanup();
  useEditorStore.getState().clear();
  useSettingsStore.getState().setDirection("ltr");
});

describe("checklist items in the editor", () => {
  it("show due-date and priority controls", () => {
    seed(makeBlock("checklist", { html: "Ship it", checked: false }, { pageId: PAGE_ID }));
    renderList();

    expect(screen.getByLabelText("Due date")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Priority:/ })).toBeInTheDocument();
  });

  it("are not added to bullet or numbered lists", () => {
    seed(
      makeBlock("bulletList", { html: "a" }, { pageId: PAGE_ID, order: 0 }),
      makeBlock("numberedList", { html: "b" }, { pageId: PAGE_ID, order: 1 }),
    );
    renderList();

    expect(screen.queryByLabelText("Due date")).not.toBeInTheDocument();
  });

  it("store a picked due date in the block and keep its text and checked state", () => {
    const block = makeBlock(
      "checklist",
      { html: "Ship it", checked: true },
      { pageId: PAGE_ID },
    );
    seed(block);
    renderList();

    const input = screen.getByLabelText("Due date");
    fireEvent.change(input, { target: { value: "2026-12-01" } });
    fireEvent.blur(input);

    expect(contentOf(block.id)).toEqual({ html: "Ship it", checked: true, due: "2026-12-01" });
  });

  it("store a priority chosen from the menu", () => {
    const block = makeBlock("checklist", { html: "Ship it" }, { pageId: PAGE_ID });
    seed(block);
    renderList();

    fireEvent.keyDown(screen.getByRole("button", { name: /^Priority:/ }), { key: "Enter" });
    fireEvent.click(
      within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "High" }),
    );

    expect(contentOf(block.id)).toEqual({ html: "Ship it", priority: 1 });
  });

  it("remove the stored date when it is cleared", () => {
    const block = makeBlock(
      "checklist",
      { html: "Ship it", due: "2026-12-01", priority: 2 },
      { pageId: PAGE_ID },
    );
    seed(block);
    renderList();

    fireEvent.click(screen.getByRole("button", { name: "Clear due date" }));

    expect(contentOf(block.id)).toEqual({ html: "Ship it", priority: 2 });
  });

  it("flag an item that is past due", () => {
    seed(
      makeBlock(
        "checklist",
        { html: "Late", due: "2000-01-01" },
        { pageId: PAGE_ID, order: 0 },
      ),
      makeBlock(
        "checklist",
        { html: "On time", due: "2999-01-01" },
        { pageId: PAGE_ID, order: 1 },
      ),
    );
    renderList();

    expect(screen.getAllByText("Overdue")).toHaveLength(1);
  });

  it("have no accessibility violations with the controls showing", async () => {
    seed(
      makeBlock(
        "checklist",
        { html: "Ship it", due: "2000-01-01", priority: 1 },
        { pageId: PAGE_ID },
      ),
    );
    renderList();

    // Scoped to the new controls: in jsdom axe also flags the Tiptap field itself for having
    // no accessible name, which is not caused by (or fixable in) this feature.
    const controls = screen.getByLabelText("Due date").parentElement?.parentElement;
    await expectNoA11yViolations(controls as HTMLElement);
  });
});
