import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { PageStats } from "./PageStats";
import { useEditorStore } from "@/stores/useEditorStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { makeBlock } from "@/test/fixtures";
import type { Block } from "@/types/entities";

function loadPage(blocks: Block[], pageId = "page-1") {
  useEditorStore.setState({
    blocksById: Object.fromEntries(blocks.map((block) => [block.id, block])),
    loadedPageId: pageId,
    isLoading: false,
  });
}

function words(count: number): string {
  return Array.from({ length: count }, (_, i) => `w${i}`).join(" ");
}

beforeEach(() => {
  useSettingsStore.setState({ direction: "ltr" });
  useEditorStore.setState({ blocksById: {}, loadedPageId: null, isLoading: false });
});
afterEach(cleanup);

describe("PageStats", () => {
  it("shows the word count and the reading time", () => {
    loadPage([makeBlock("paragraph", { html: `<p>${words(450)}</p>` })]);
    render(<PageStats pageId="page-1" />);
    expect(screen.getByText("Words: 450 · Reading time: about 3 min")).toBeInTheDocument();
  });

  it("shows one minute for a short page", () => {
    loadPage([makeBlock("paragraph", { html: "<p>Just a few words</p>" })]);
    render(<PageStats pageId="page-1" />);
    expect(screen.getByText("Words: 4 · Reading time: about 1 min")).toBeInTheDocument();
  });

  it("is written in Arabic when the interface is Arabic", () => {
    useSettingsStore.setState({ direction: "rtl" });
    loadPage([makeBlock("paragraph", { html: "<p>مرحبا بالعالم</p>" })]);
    render(<PageStats pageId="page-1" />);
    expect(screen.getByText("الكلمات: 2 · وقت القراءة (بالدقائق): نحو 1")).toBeInTheDocument();
  });

  it("follows the text while it is edited", async () => {
    const block = makeBlock("paragraph", { html: "<p>one two</p>" });
    loadPage([block]);
    render(<PageStats pageId="page-1" />);
    expect(screen.getByText(/Words: 2 /)).toBeInTheDocument();

    await act(async () => {
      loadPage([{ ...block, content: { html: "<p>one two three four five</p>" } }]);
    });
    expect(screen.getByText(/Words: 5 /)).toBeInTheDocument();
  });

  it("shows nothing for an empty page", () => {
    loadPage([makeBlock("paragraph", { html: "" })]);
    const { container } = render(<PageStats pageId="page-1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing while the page is loading or while another page's blocks are loaded", () => {
    loadPage([makeBlock("paragraph", { html: "<p>one two</p>" })], "page-other");
    const { container, rerender } = render(<PageStats pageId="page-1" />);
    expect(container).toBeEmptyDOMElement();

    useEditorStore.setState({ loadedPageId: "page-1", isLoading: true });
    rerender(<PageStats pageId="page-1" />);
    expect(container).toBeEmptyDOMElement();
  });
});
