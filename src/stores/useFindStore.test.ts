import { afterEach, describe, expect, it } from "vitest";

import type { FindMatch } from "@/lib/findInPage";
import {
  activeMatch,
  matchesInBlock,
  resetFindStore,
  useFindStore,
} from "@/stores/useFindStore";

function match(blockId: string, start: number, occurrence = 0): FindMatch {
  return { blockId, start, end: start + 1, occurrence };
}

const store = () => useFindStore.getState();

afterEach(resetFindStore);

describe("attaching a page", () => {
  it("starts closed and with nothing found", () => {
    expect(store()).toMatchObject({ pageId: null, isOpen: false, query: "", matches: [] });
  });

  it("closes the bar and drops the matches when another page is attached, but keeps the query", () => {
    store().attachPage("a");
    store().open();
    store().setQuery("word");
    store().setMatches([match("b1", 0)]);

    store().attachPage("b");

    expect(store()).toMatchObject({ pageId: "b", isOpen: false, query: "word", matches: [] });
  });

  it("does nothing when the same page is attached again", () => {
    store().attachPage("a");
    store().open();
    store().attachPage("a");
    expect(store().isOpen).toBe(true);
  });

  it("detaching closes the bar so the browser's own find works again elsewhere", () => {
    store().attachPage("a");
    store().open();
    store().detachPage();
    expect(store()).toMatchObject({ pageId: null, isOpen: false });
  });
});

describe("open and close", () => {
  it("asks the bar to take focus every time it is opened, even when already open", () => {
    const before = store().focusTick;
    store().open();
    store().open();
    expect(store().focusTick).toBe(before + 2);
  });

  it("does not ask for scrolling by itself, since the matches are not ready yet", () => {
    const before = store().scrollTick;
    store().open();
    store().setQuery("x");
    store().setOptions({ wholeWord: true });
    expect(store().scrollTick).toBe(before);
  });

  it("clears the matches on close but keeps the query and options", () => {
    store().open();
    store().setQuery("word");
    store().setOptions({ wholeWord: true });
    store().setMatches([match("b1", 0)], 0);

    store().close();

    expect(store()).toMatchObject({
      isOpen: false,
      query: "word",
      matches: [],
      activeIndex: 0,
      options: { wholeWord: true },
    });
  });
});

describe("query and options", () => {
  it("go back to the first match when either changes", () => {
    store().setMatches([match("b", 0), match("b", 5), match("b", 9)], 2);
    store().setQuery("x");
    expect(store().activeIndex).toBe(0);

    store().setMatches([match("b", 0), match("b", 5)], 1);
    store().setOptions({ caseSensitive: true });
    expect(store().activeIndex).toBe(0);
  });

  it("merge option changes instead of replacing them", () => {
    store().setOptions({ caseSensitive: true });
    store().setOptions({ wholeWord: true });
    expect(store().options).toEqual({ caseSensitive: true, wholeWord: true });
  });
});

describe("stepping through matches", () => {
  const three = [match("b", 0), match("b", 5), match("c", 2)];

  it("moves forward and wraps from the last match to the first", () => {
    store().setMatches(three, 0);
    store().next();
    store().next();
    expect(store().activeIndex).toBe(2);
    store().next();
    expect(store().activeIndex).toBe(0);
  });

  it("moves back and wraps from the first match to the last", () => {
    store().setMatches(three, 0);
    store().previous();
    expect(store().activeIndex).toBe(2);
    store().previous();
    expect(store().activeIndex).toBe(1);
  });

  it("does nothing, and asks for no scrolling, when there are no matches", () => {
    const before = store().scrollTick;
    store().next();
    store().previous();
    expect(store().activeIndex).toBe(0);
    expect(store().scrollTick).toBe(before);
  });

  it("asks the page to scroll to the match it moved to", () => {
    store().setMatches(three, 0);
    const before = store().scrollTick;
    store().next();
    store().previous();
    expect(store().scrollTick).toBe(before + 2);
  });

  it("can be asked to scroll without moving", () => {
    store().setMatches(three, 1);
    const before = store().scrollTick;
    store().requestScroll();
    expect(store().scrollTick).toBe(before + 1);
    expect(store().activeIndex).toBe(1);
  });
});

describe("setMatches", () => {
  it("keeps the current position when the list is refreshed", () => {
    store().setMatches([match("b", 0), match("b", 5), match("b", 9)], 2);
    store().setMatches([match("b", 0), match("b", 5), match("b", 9)]);
    expect(store().activeIndex).toBe(2);
  });

  it("clamps the position when the list gets shorter", () => {
    store().setMatches([match("b", 0), match("b", 5), match("b", 9)], 2);
    store().setMatches([match("b", 0)]);
    expect(store().activeIndex).toBe(0);
  });

  it("goes to 0 for an empty list and shares one empty array", () => {
    store().setMatches([match("b", 0)], 0);
    store().setMatches([]);
    const first = store().matches;
    store().setMatches([]);
    expect(store().activeIndex).toBe(0);
    expect(store().matches).toBe(first);
  });

  it("accepts a position given with the list", () => {
    store().setMatches([match("b", 0), match("b", 5)], 1);
    expect(activeMatch(store())).toEqual(match("b", 5));
  });
});

describe("activeMatch", () => {
  it("is null when nothing was found", () => {
    expect(activeMatch(store())).toBeNull();
  });
});

describe("matchesInBlock", () => {
  const list = [match("a", 0), match("b", 3), match("a", 7, 1)];

  it("returns the matches of one block, in order", () => {
    expect(matchesInBlock(list, "a").map((m) => m.start)).toEqual([0, 7]);
    expect(matchesInBlock(list, "b")).toHaveLength(1);
  });

  it("returns the same array for the same inputs, so editors can tell nothing changed", () => {
    expect(matchesInBlock(list, "a")).toBe(matchesInBlock(list, "a"));
    expect(matchesInBlock(list, "none")).toBe(matchesInBlock(list, "other"));
  });

  it("gives an empty list for a block without matches", () => {
    expect(matchesInBlock(list, "zzz")).toEqual([]);
  });
});
