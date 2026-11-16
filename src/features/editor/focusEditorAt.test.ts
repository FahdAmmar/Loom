import { Editor } from "@tiptap/core";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { focusEditorAt } from "@/features/editor/focusEditorAt";
import { createTextExtensions } from "@/features/editor/textExtensions";

let editor: Editor | null = null;
const host = document.createElement("div");

function mountEditor(html: string) {
  document.body.append(host);
  editor = new Editor({ element: host, extensions: createTextExtensions(), content: html });
  return editor;
}

beforeAll(() => {
  // Placing a caret asks the document which element is at a point, which jsdom cannot answer;
  // "nothing" is a valid answer (a click beside the text).
  document.elementFromPoint = () => null;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
  editor?.destroy();
  editor = null;
  host.remove();
});

describe("focusEditorAt", () => {
  it("focuses the editor at once, not on a later frame", () => {
    const instance = mountEditor("<p>Hello world</p>");

    focusEditorAt(instance, "end");

    expect(instance.view.hasFocus()).toBe(true);
  });

  it("puts the caret at the start or at the end", () => {
    const instance = mountEditor("<p>Hello world</p>");

    focusEditorAt(instance, "start");
    expect(instance.state.selection.from).toBe(1);

    focusEditorAt(instance, "end");
    expect(instance.state.selection.from).toBe(instance.state.doc.content.size - 1);
  });

  it("falls back to the end when a click lands beside the text", () => {
    const instance = mountEditor("<p>Hello world</p>");

    focusEditorAt(instance, { x: 5000, y: 5000 });

    expect(instance.state.selection.from).toBe(instance.state.doc.content.size - 1);
  });

  it("does not take the focus back after the reader has moved on", async () => {
    const instance = mountEditor("<p>Hello world</p>");
    const next = document.createElement("button");
    document.body.append(next);

    focusEditorAt(instance, "end");
    next.focus(); // the next Tab press, before the next frame
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(next).toHaveFocus();
    next.remove();
  });
});
