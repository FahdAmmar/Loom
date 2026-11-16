import { fireEvent, renderHook, cleanup } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { useGlobalShortcuts } from "./useGlobalShortcuts";
import type { FindMatch } from "@/lib/findInPage";
import { resetFindStore, useFindStore } from "@/stores/useFindStore";
import { useFocusModeStore } from "@/stores/useFocusModeStore";

function wrapper({ children }: { children: ReactNode }) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

afterEach(() => {
  cleanup();
  useFocusModeStore.setState({ isFocused: false });
  resetFindStore();
  window.getSelection()?.removeAllRanges();
});

describe("useGlobalShortcuts — focus mode", () => {
  it("toggles focus mode with ⌘⇧F", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    fireEvent.keyDown(window, { key: "F", metaKey: true, shiftKey: true });
    expect(useFocusModeStore.getState().isFocused).toBe(true);
    fireEvent.keyDown(window, { key: "f", ctrlKey: true, shiftKey: true });
    expect(useFocusModeStore.getState().isFocused).toBe(false);
  });

  it("does not toggle focus mode with ⌘F alone", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    fireEvent.keyDown(window, { key: "f", metaKey: true });
    expect(useFocusModeStore.getState().isFocused).toBe(false);
  });
});

function match(blockId: string, start: number): FindMatch {
  return { blockId, start, end: start + 3, occurrence: 0 };
}

/** Presses a key on the window and returns whether the page let the browser handle it. */
function press(init: KeyboardEventInit): boolean {
  const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true });
  window.dispatchEvent(event);
  return !event.defaultPrevented;
}

describe("useGlobalShortcuts — find in page", () => {
  it("opens the find bar with ⌘F or Ctrl+F on a page, and keeps the browser out of it", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    useFindStore.getState().attachPage("page-1");

    expect(press({ key: "f", ctrlKey: true })).toBe(false);
    expect(useFindStore.getState().isOpen).toBe(true);

    useFindStore.getState().close();
    expect(press({ key: "f", metaKey: true })).toBe(false);
    expect(useFindStore.getState().isOpen).toBe(true);
  });

  it("asks the bar for focus again when it is already open", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    useFindStore.getState().attachPage("page-1");
    press({ key: "f", ctrlKey: true });
    const before = useFindStore.getState().focusTick;

    press({ key: "f", ctrlKey: true });

    expect(useFindStore.getState().focusTick).toBe(before + 1);
  });

  it("leaves ⌘F to the browser when no page is on screen", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });

    expect(press({ key: "f", ctrlKey: true })).toBe(true);
    expect(useFindStore.getState().isOpen).toBe(false);
  });

  it("starts with the selected text as the query", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    useFindStore.getState().attachPage("page-1");
    const paragraph = document.createElement("p");
    paragraph.textContent = "find me";
    document.body.append(paragraph);
    window.getSelection()?.selectAllChildren(paragraph);

    press({ key: "f", ctrlKey: true });

    expect(useFindStore.getState().query).toBe("find me");
    paragraph.remove();
  });

  it("keeps the last query when nothing is selected", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    useFindStore.getState().attachPage("page-1");
    useFindStore.getState().setQuery("earlier");

    press({ key: "f", ctrlKey: true });

    expect(useFindStore.getState().query).toBe("earlier");
  });

  it("ignores a selection that is too long or spans lines", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    useFindStore.getState().attachPage("page-1");
    const block = document.createElement("div");
    block.innerHTML = `<p>${"x".repeat(101)}</p>`;
    document.body.append(block);
    window.getSelection()?.selectAllChildren(block);
    press({ key: "f", ctrlKey: true });
    expect(useFindStore.getState().query).toBe("");

    block.textContent = "one\ntwo";
    window.getSelection()?.selectAllChildren(block);
    press({ key: "f", ctrlKey: true });
    expect(useFindStore.getState().query).toBe("");
    block.remove();
  });

  it("steps through the matches with ⌘G and ⌘⇧G while the bar is open", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    const find = useFindStore.getState();
    find.attachPage("page-1");
    find.open();
    find.setMatches([match("a", 0), match("a", 5), match("b", 0)], 0);

    expect(press({ key: "g", ctrlKey: true })).toBe(false);
    expect(useFindStore.getState().activeIndex).toBe(1);
    press({ key: "g", metaKey: true });
    press({ key: "g", metaKey: true });
    expect(useFindStore.getState().activeIndex).toBe(0);
    press({ key: "G", ctrlKey: true, shiftKey: true });
    expect(useFindStore.getState().activeIndex).toBe(2);
  });

  it("leaves ⌘G alone while the bar is closed", () => {
    renderHook(() => useGlobalShortcuts(), { wrapper });
    useFindStore.getState().attachPage("page-1");

    expect(press({ key: "g", ctrlKey: true })).toBe(true);
  });
});
