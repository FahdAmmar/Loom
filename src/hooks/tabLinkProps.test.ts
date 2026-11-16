import { afterEach, describe, expect, it, vi } from "vitest";

import { tabLinkProps } from "@/hooks/tabLinkProps";
import { useTabsStore } from "@/stores/useTabsStore";

const PATH = "/w/default/p/abc";

/** The parts of a mouse event that `tabLinkProps` reads. */
function mouse(init: { button: number; ctrlKey?: boolean; metaKey?: boolean }) {
  return { ctrlKey: false, metaKey: false, preventDefault: vi.fn(), ...init };
}

afterEach(() => {
  localStorage.clear();
  useTabsStore.setState({ tabs: [], activeTabId: null });
});

describe("tabLinkProps", () => {
  it("opens a tab, and cancels the click, on a Ctrl click", () => {
    const event = mouse({ button: 0, ctrlKey: true });
    tabLinkProps(PATH).onClick(event as never);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(useTabsStore.getState().tabs.map((tab) => tab.path)).toEqual([PATH]);
  });

  it("opens a tab on a ⌘ click and on a middle click", () => {
    tabLinkProps(PATH).onClick(mouse({ button: 0, metaKey: true }) as never);
    tabLinkProps("/w/default/p/def").onAuxClick(mouse({ button: 1 }) as never);

    expect(useTabsStore.getState().tabs).toHaveLength(2);
  });

  it("leaves a plain click to the link", () => {
    const event = mouse({ button: 0 });
    tabLinkProps(PATH).onClick(event as never);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(useTabsStore.getState().tabs).toEqual([]);
  });

  it("runs the plain-click callback only for an ordinary click", () => {
    const onPlainClick = vi.fn();
    const props = tabLinkProps(PATH, onPlainClick);

    props.onClick(mouse({ button: 0, ctrlKey: true }) as never);
    props.onAuxClick(mouse({ button: 1 }) as never);
    expect(onPlainClick).not.toHaveBeenCalled();

    props.onClick(mouse({ button: 0 }) as never);
    expect(onPlainClick).toHaveBeenCalledTimes(1);
  });

  it("ignores a right-button auxiliary click", () => {
    const event = mouse({ button: 2 });
    tabLinkProps(PATH).onAuxClick(event as never);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(useTabsStore.getState().tabs).toEqual([]);
  });

  it("does not open the same page twice", () => {
    const props = tabLinkProps(PATH);
    props.onClick(mouse({ button: 0, ctrlKey: true }) as never);
    props.onClick(mouse({ button: 0, ctrlKey: true }) as never);

    expect(useTabsStore.getState().tabs).toHaveLength(1);
  });

  it("stops Windows from autoscrolling on a middle press", () => {
    const event = mouse({ button: 1 });
    tabLinkProps(PATH).onMouseDown(event as never);

    expect(event.preventDefault).toHaveBeenCalled();
  });
});
