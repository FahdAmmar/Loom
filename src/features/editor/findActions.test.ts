import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { replaceActiveMatch, replaceAllMatches } from "@/features/editor/findActions";
import {
  blocksInReadingOrder,
  DEFAULT_FIND_OPTIONS,
  findMatches,
  htmlToFindText,
  type FindOptions,
} from "@/lib/findInPage";
import { editorHistory, useEditorStore } from "@/stores/useEditorStore";
import { activeMatch, resetFindStore, useFindStore } from "@/stores/useFindStore";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

const PAGE_ID = "page-1";

function seed(...blocks: Block[]) {
  useEditorStore.setState({
    blocksById: Object.fromEntries(blocks.map((block) => [block.id, block])),
    loadedPageId: PAGE_ID,
  });
}

/** Runs a search the way the find bar does, with the first match active. */
function search(query: string, options: FindOptions = DEFAULT_FIND_OPTIONS, activeIndex = 0) {
  const find = useFindStore.getState();
  find.attachPage(PAGE_ID);
  find.open();
  find.setQuery(query);
  find.setOptions(options);
  const blocks = blocksInReadingOrder(useEditorStore.getState().blocksById, PAGE_ID);
  find.setMatches(findMatches(blocks, query, options), activeIndex);
}

function textOf(block: Block): string {
  const current = useEditorStore.getState().blocksById[block.id].content;
  return typeof current.html === "string" ? htmlToFindText(current.html) : String(current.code);
}

function paragraph(html: string, order: number) {
  return makeBlock("paragraph", { html }, { pageId: PAGE_ID, order });
}

beforeEach(() => {
  editorHistory.clear();
});
afterEach(() => {
  resetFindStore();
  useEditorStore.getState().clear();
  editorHistory.clear();
});

describe("replaceAllMatches", () => {
  it("replaces every match across text blocks and code, and returns how many", () => {
    const a = paragraph("<p>the cat and the cat</p>", 0);
    const b = makeBlock("heading1", { html: "<p>Cat</p>" }, { pageId: PAGE_ID, order: 1 });
    const code = makeBlock(
      "code",
      { code: "const cat = 1", language: "typescript" },
      { pageId: PAGE_ID, order: 2 },
    );
    seed(a, b, code);
    search("cat");

    expect(replaceAllMatches("dog")).toBe(4);

    expect(textOf(a)).toBe("the dog and the dog");
    expect(textOf(b)).toBe("dog");
    expect(textOf(code)).toBe("const dog = 1");
    expect(useEditorStore.getState().blocksById[code.id].content.language).toBe("typescript");
  });

  it("changes only the blocks that have a match", () => {
    const hit = paragraph("<p>cat</p>", 0);
    const miss = paragraph("<p>bird</p>", 1);
    seed(hit, miss);
    search("cat");

    replaceAllMatches("dog");

    expect(useEditorStore.getState().blocksById[miss.id]).toBe(miss);
  });

  it("is one undo step, and one redo step", async () => {
    const a = paragraph("<p>cat</p>", 0);
    const b = paragraph("<p>a cat</p>", 1);
    const c = paragraph("<p>cat cat</p>", 2);
    seed(a, b, c);
    search("cat");

    replaceAllMatches("dog");
    expect(editorHistory.getState().undoLabel).toBe("history.replaceAll");

    await editorHistory.undo();
    expect([textOf(a), textOf(b), textOf(c)]).toEqual(["cat", "a cat", "cat cat"]);
    expect(editorHistory.getState().undoLabel).toBeNull();

    await editorHistory.redo();
    expect([textOf(a), textOf(b), textOf(c)]).toEqual(["dog", "a dog", "dog dog"]);
  });

  it("restores the original stored html exactly on undo", async () => {
    const original = "<p>a <strong>cat</strong></p>";
    const block = paragraph(original, 0);
    seed(block);
    search("cat");

    replaceAllMatches("dog");
    await editorHistory.undo();

    expect(useEditorStore.getState().blocksById[block.id].content.html).toBe(original);
  });

  it("deletes the matches for an empty replacement", () => {
    const block = paragraph("<p>a-b-c</p>", 0);
    seed(block);
    search("-");
    expect(replaceAllMatches("")).toBe(2);
    expect(textOf(block)).toBe("abc");
  });

  it("turns a pasted line break in the replacement into a space", () => {
    const block = paragraph("<p>x</p>", 0);
    seed(block);
    search("x");
    replaceAllMatches("a\nb");
    expect(textOf(block)).toBe("a b");
  });

  it("does nothing, and records nothing, when there are no matches", () => {
    seed(paragraph("<p>abc</p>", 0));
    search("zzz");
    expect(replaceAllMatches("x")).toBe(0);
    expect(editorHistory.getState().undoLabel).toBeNull();
  });

  it("skips a match whose block has gone", () => {
    const block = paragraph("<p>cat</p>", 0);
    seed(block);
    search("cat");
    useEditorStore.setState({ blocksById: {} });
    expect(replaceAllMatches("dog")).toBe(0);
  });
});

describe("replaceActiveMatch", () => {
  it("replaces only the active match and moves on to the next one", () => {
    const a = paragraph("<p>cat cat</p>", 0);
    const b = paragraph("<p>cat</p>", 1);
    seed(a, b);
    search("cat");

    expect(replaceActiveMatch("dog")).toBe(true);

    expect(textOf(a)).toBe("dog cat");
    expect(textOf(b)).toBe("cat");
    const find = useFindStore.getState();
    expect(find.matches).toHaveLength(2);
    expect(activeMatch(find)).toMatchObject({ blockId: a.id, start: 4 });
  });

  it("moves into the next block when the block has no more matches", () => {
    const a = paragraph("<p>cat</p>", 0);
    const b = paragraph("<p>cat</p>", 1);
    seed(a, b);
    search("cat");

    replaceActiveMatch("dog");

    expect(activeMatch(useFindStore.getState())).toMatchObject({ blockId: b.id, start: 0 });
  });

  it("wraps to the first match after replacing the last one", () => {
    const a = paragraph("<p>cat cat</p>", 0);
    seed(a);
    search("cat", DEFAULT_FIND_OPTIONS, 1);

    replaceActiveMatch("dog");

    expect(textOf(a)).toBe("cat dog");
    expect(activeMatch(useFindStore.getState())).toMatchObject({ start: 0 });
  });

  it("does not stop on its own replacement when that contains the query", () => {
    const a = paragraph("<p>a a</p>", 0);
    seed(a);
    search("a");

    replaceActiveMatch("aa");

    expect(textOf(a)).toBe("aa a");
    expect(activeMatch(useFindStore.getState())).toMatchObject({ start: 3 });
  });

  it("leaves no active match after replacing the only one", () => {
    const a = paragraph("<p>cat</p>", 0);
    seed(a);
    search("cat");

    replaceActiveMatch("dog");

    expect(useFindStore.getState().matches).toEqual([]);
    expect(activeMatch(useFindStore.getState())).toBeNull();
  });

  it("asks the page to scroll to the next match", () => {
    seed(paragraph("<p>cat cat</p>", 0));
    search("cat");
    const before = useFindStore.getState().scrollTick;
    replaceActiveMatch("dog");
    expect(useFindStore.getState().scrollTick).toBe(before + 1);
  });

  it("is its own undo step, labelled Replace", async () => {
    const a = paragraph("<p>cat cat</p>", 0);
    seed(a);
    search("cat");

    replaceActiveMatch("dog");
    expect(editorHistory.getState().undoLabel).toBe("history.replace");

    await editorHistory.undo();
    expect(textOf(a)).toBe("cat cat");
  });

  it("does nothing when nothing is selected", () => {
    seed(paragraph("<p>abc</p>", 0));
    search("zzz");
    expect(replaceActiveMatch("x")).toBe(false);
  });

  it("does nothing when no page is attached", () => {
    const a = paragraph("<p>cat</p>", 0);
    seed(a);
    search("cat");
    useFindStore.getState().detachPage();
    expect(replaceActiveMatch("dog")).toBe(false);
    expect(textOf(a)).toBe("cat");
  });
});
