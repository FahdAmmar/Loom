import { DndContext } from "@dnd-kit/core";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { BlockList } from "@/features/editor/components/BlockList";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { useEditorStore } from "@/stores/useEditorStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { makeBlock } from "@/test/fixtures";

const PAGE_ID = "page-1";

function renderItems(...htmls: string[]) {
  const blocks = htmls.map((html, order) =>
    makeBlock("bulletList", { html }, { id: `item-${order}`, pageId: PAGE_ID, order }),
  );
  useEditorStore.setState({ blocksById: Object.fromEntries(blocks.map((b) => [b.id, b])) });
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

beforeEach(() => {
  useEditorStore.getState().clear();
  useSettingsStore.getState().setDirection("rtl");
});
afterEach(() => {
  cleanup();
  useEditorStore.getState().clear();
  useSettingsStore.getState().setDirection("ltr");
});

describe("list items in a right-to-left page", () => {
  // The bullet sits at the start of the item, so the item must take the direction of its own
  // text; otherwise an English item shows its bullet on the far right, away from the words.
  it("take the direction of their own text", () => {
    const { container } = renderItems("Reading list", "قائمة القراءة");

    expect(container.querySelector('li[data-block-id="item-0"]')).toHaveAttribute("dir", "ltr");
    expect(container.querySelector('li[data-block-id="item-1"]')).toHaveAttribute("dir", "rtl");
  });

  it("keep the page direction while empty", () => {
    const { container } = renderItems("");

    expect(container.querySelector('li[data-block-id="item-0"]')).not.toHaveAttribute("dir");
  });
});
