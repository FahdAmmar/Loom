import { describe, expect, it } from "vitest";

import {
  pageLinkLabel,
  pageLinkTitleOf,
  splitBlockLinkTarget,
  splitWikilinkQuery,
} from "@/lib/pageLink";

describe("pageLinkLabel and pageLinkTitleOf", () => {
  it("shows only the page title for a link to a whole page", () => {
    expect(pageLinkLabel("Roadmap")).toBe("↗ Roadmap");
    expect(pageLinkLabel("Roadmap", null)).toBe("↗ Roadmap");
  });

  it("adds the heading after the title", () => {
    expect(pageLinkLabel("Roadmap", "Q4 goals")).toBe("↗ Roadmap › Q4 goals");
  });

  it("gets the title back out of either label", () => {
    expect(pageLinkTitleOf("↗ Roadmap")).toBe("Roadmap");
    expect(pageLinkTitleOf("↗ Roadmap › Q4 goals", "Q4 goals")).toBe("Roadmap");
  });

  it("keeps a title that itself contains the separator", () => {
    expect(pageLinkTitleOf("↗ A › B › Intro", "Intro")).toBe("A › B");
  });

  it("leaves the text alone when it does not end with the heading", () => {
    expect(pageLinkTitleOf("↗ Roadmap", "Q4 goals")).toBe("Roadmap");
  });
});

describe("splitWikilinkQuery", () => {
  it("has no heading when there is no #", () => {
    expect(splitWikilinkQuery("Getting started")).toEqual({
      title: "Getting started",
      heading: null,
      block: null,
    });
  });

  it("splits the page name from the heading text", () => {
    expect(splitWikilinkQuery("Getting started#Install")).toEqual({
      title: "Getting started",
      heading: "Install",
      block: null,
    });
  });

  it("gives an empty heading as soon as # is typed", () => {
    expect(splitWikilinkQuery("Notes#")).toEqual({ title: "Notes", heading: "", block: null });
  });

  it("splits at the first # only", () => {
    expect(splitWikilinkQuery("Notes#C# basics")).toEqual({
      title: "Notes",
      heading: "C# basics",
      block: null,
    });
  });

  it("stays a page query when the page name is missing", () => {
    expect(splitWikilinkQuery("#Install")).toEqual({
      title: "#Install",
      heading: null,
      block: null,
    });
    expect(splitWikilinkQuery("  #Install")).toEqual({
      title: "  #Install",
      heading: null,
      block: null,
    });
  });

  it("works for Arabic text", () => {
    expect(splitWikilinkQuery("البداية#التثبيت")).toEqual({
      title: "البداية",
      heading: "التثبيت",
      block: null,
    });
  });

  it("splits the page name from the block text at ^", () => {
    expect(splitWikilinkQuery("Notes^wor")).toEqual({
      title: "Notes",
      heading: null,
      block: "wor",
    });
  });

  it("gives an empty block text as soon as ^ is typed", () => {
    expect(splitWikilinkQuery("Notes^")).toEqual({ title: "Notes", heading: null, block: "" });
  });

  it("uses whichever of # and ^ comes first", () => {
    expect(splitWikilinkQuery("Notes^a#b")).toEqual({
      title: "Notes",
      heading: null,
      block: "a#b",
    });
    expect(splitWikilinkQuery("Notes#a^b")).toEqual({
      title: "Notes",
      heading: "a^b",
      block: null,
    });
  });

  it("stays a page query when ^ has no page name before it", () => {
    expect(splitWikilinkQuery("^word")).toEqual({ title: "^word", heading: null, block: null });
  });
});

describe("splitBlockLinkTarget", () => {
  it("reads the title and the block id", () => {
    expect(splitBlockLinkTarget("Roadmap^block-1")).toEqual({
      title: "Roadmap",
      blockId: "block-1",
    });
  });

  it("splits at the last ^, so a title may contain one", () => {
    expect(splitBlockLinkTarget("C^2 notes^block-9")).toEqual({
      title: "C^2 notes",
      blockId: "block-9",
    });
  });

  it("is not a block link without a title or an id", () => {
    expect(splitBlockLinkTarget("Roadmap")).toBeNull();
    expect(splitBlockLinkTarget("^block-1")).toBeNull();
    expect(splitBlockLinkTarget("Roadmap^")).toBeNull();
  });

  it("is not a block link when what follows ^ has spaces", () => {
    expect(splitBlockLinkTarget("Roadmap^two words")).toBeNull();
  });
});
