import { beforeEach, describe, expect, it } from "vitest";

import { ApiError } from "@/api/client";
import { mockDb } from "@/api/_mockDb";
import * as linksApi from "@/api/links";
import * as pagesApi from "@/api/pages";
import * as propertiesApi from "@/api/pageProperties";
import { MAX_RELATION_PAGES } from "@/lib/relations";

const PAGE_ID = "test-page";

beforeEach(() => {});

describe("addProperty — select options", () => {
  it("stores a cleaned option list on a select property", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Priority", "select", [
      " Low ",
      "High",
      "low",
    ]);
    expect(property.options).toEqual(["Low", "High"]);
  });

  it("leaves options unset when none are given, so the shared preset applies", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Status", "select");
    expect(property.options).toBeUndefined();
  });

  it("ignores options on a property that isn't a select", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Notes", "text", ["a", "b"]);
    expect(property.options).toBeUndefined();
  });
});

describe("addSelectOptionsToPages", () => {
  it("appends the choices to every select property of that name, in one call", async () => {
    const a = await propertiesApi.addProperty("page-a", "Status", "select", ["Todo", "Done"]);
    const b = await propertiesApi.addProperty("page-b", "Status", "select", ["Todo"]);

    const updated = await propertiesApi.addSelectOptionsToPages(
      ["page-a", "page-b"],
      "Status",
      ["Review"],
    );

    expect(updated.map((p) => p.id).sort()).toEqual([a.id, b.id].sort());
    const stored = await propertiesApi.getPropertiesForPages(["page-a", "page-b"]);
    expect(stored.find((p) => p.id === a.id)?.options).toEqual(["Todo", "Done", "Review"]);
    expect(stored.find((p) => p.id === b.id)?.options).toEqual(["Todo", "Review"]);
  });

  it("starts from the shared preset for a property that had no choices of its own", async () => {
    await propertiesApi.addProperty("page-a", "Status", "select");

    const [updated] = await propertiesApi.addSelectOptionsToPages(["page-a"], "Status", [
      "Review",
    ]);

    expect(updated.options).toEqual([
      "Not started",
      "In progress",
      "Published",
      "Archived",
      "Review",
    ]);
  });

  it("keeps each card's current value", async () => {
    const property = await propertiesApi.addProperty("page-a", "Status", "select", ["Todo"]);
    await propertiesApi.updatePropertyValue(property.id, "Todo");

    const [updated] = await propertiesApi.addSelectOptionsToPages(["page-a"], "Status", [
      "New",
    ]);

    expect(updated.value).toBe("Todo");
  });

  it("cleans the names and ignores a choice the property already has, in any case", async () => {
    await propertiesApi.addProperty("page-a", "Status", "select", ["Todo"]);

    const [updated] = await propertiesApi.addSelectOptionsToPages(["page-a"], "Status", [
      "  todo ",
      "  Needs   review ",
    ]);

    expect(updated.options).toEqual(["Todo", "Needs review"]);
  });

  it("leaves other pages, other names and other types alone", async () => {
    await propertiesApi.addProperty("page-a", "Status", "select", ["Todo"]);
    const elsewhere = await propertiesApi.addProperty("page-z", "Status", "select", ["Todo"]);
    const other = await propertiesApi.addProperty("page-a", "Priority", "select", ["Low"]);
    const text = await propertiesApi.addProperty("page-a", "Notes", "text");

    await propertiesApi.addSelectOptionsToPages(["page-a"], "Status", ["Review"]);

    const stored = await propertiesApi.getPropertiesForPages(["page-a", "page-z"]);
    expect(stored.find((p) => p.id === elsewhere.id)?.options).toEqual(["Todo"]);
    expect(stored.find((p) => p.id === other.id)?.options).toEqual(["Low"]);
    expect(stored.find((p) => p.id === text.id)?.options).toBeUndefined();
  });

  it("rejects an empty name without saving anything", async () => {
    const property = await propertiesApi.addProperty("page-a", "Status", "select", ["Todo"]);

    await expect(
      propertiesApi.addSelectOptionsToPages(["page-a"], "Status", ["  ", ""]),
    ).rejects.toMatchObject({ status: 400 });

    const [stored] = await propertiesApi.getPropertiesForPages(["page-a"]);
    expect(stored.options).toEqual(property.options);
  });

  it("throws a 404 when no page has such a select property", async () => {
    await propertiesApi.addProperty("page-a", "Notes", "text");

    await expect(
      propertiesApi.addSelectOptionsToPages(["page-a"], "Notes", ["x"]),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("updatePropertyOptions", () => {
  it("replaces the options and keeps the current value", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Priority", "select", ["Low"]);
    await propertiesApi.updatePropertyValue(property.id, "Low");

    const updated = await propertiesApi.updatePropertyOptions(property.id, ["Urgent", "Later"]);

    expect(updated.options).toEqual(["Urgent", "Later"]);
    expect(updated.value).toBe("Low");
    const [stored] = await propertiesApi.getPropertiesForPage(PAGE_ID);
    expect(stored.options).toEqual(["Urgent", "Later"]);
  });

  it("reverts to the shared preset when given an empty list", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Priority", "select", ["Low"]);

    const updated = await propertiesApi.updatePropertyOptions(property.id, ["  ", ""]);

    expect(updated.options).toBeUndefined();
  });

  it("rejects a property that isn't a select", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Notes", "text");
    await expect(propertiesApi.updatePropertyOptions(property.id, ["a"])).rejects.toMatchObject(
      {
        status: 400,
      },
    );
  });

  it("throws an ApiError for an unknown property id", async () => {
    await expect(propertiesApi.updatePropertyOptions("nope", ["a"])).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});

describe("multi-select properties", () => {
  it("stores a cleaned option list and starts empty", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Tags", "multiSelect", [
      " Work ",
      "Home",
      "work",
    ]);
    expect(property.options).toEqual(["Work", "Home"]);
    expect(property.value).toBeNull();
  });

  it("saves a list of choices in the options' order, once each", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Tags", "multiSelect", [
      "Work",
      "Home",
      "Play",
    ]);
    const updated = await propertiesApi.updatePropertyValue(property.id, [
      "Play",
      "Work",
      "Play",
    ]);
    expect(updated.value).toEqual(["Work", "Play"]);
  });

  it("drops a choice that is not among the options", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Tags", "multiSelect", ["Work"]);
    const updated = await propertiesApi.updatePropertyValue(property.id, ["Work", "Nope"]);
    expect(updated.value).toEqual(["Work"]);
  });

  it("saves null, never an empty list, when nothing is chosen", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Tags", "multiSelect", ["Work"]);
    expect((await propertiesApi.updatePropertyValue(property.id, [])).value).toBeNull();
    expect((await propertiesApi.updatePropertyValue(property.id, ["Nope"])).value).toBeNull();
    expect((await propertiesApi.updatePropertyValue(property.id, null)).value).toBeNull();
  });

  it("rejects a value that is not a list of strings", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Tags", "multiSelect", ["Work"]);
    await expect(propertiesApi.updatePropertyValue(property.id, "Work")).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      propertiesApi.updatePropertyValue(property.id, [1] as unknown as string[]),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("lets the options be edited", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Tags", "multiSelect", ["Work"]);
    const updated = await propertiesApi.updatePropertyOptions(property.id, ["Work", "Home"]);
    expect(updated.options).toEqual(["Work", "Home"]);
  });

  it("uses the shared preset when it has no options of its own", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Stage", "multiSelect");
    const updated = await propertiesApi.updatePropertyValue(property.id, ["In progress"]);
    expect(updated.value).toEqual(["In progress"]);
  });
});

describe("URL properties", () => {
  it("starts empty and has no options", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Source", "url", ["a"]);
    expect(property.value).toBeNull();
    expect(property.options).toBeUndefined();
  });

  it("stores the normalised address, adding https:// to a bare domain", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Source", "url");
    const updated = await propertiesApi.updatePropertyValue(property.id, " example.com/a ");
    expect(updated.value).toBe("https://example.com/a");
  });

  it("clears the value for an empty string or null", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Source", "url");
    await propertiesApi.updatePropertyValue(property.id, "https://example.com");
    expect((await propertiesApi.updatePropertyValue(property.id, "")).value).toBeNull();
    expect((await propertiesApi.updatePropertyValue(property.id, null)).value).toBeNull();
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "mailto:a@b.co",
    "ftp://example.com",
    "http://",
    `https://example.com/${"a".repeat(2100)}`,
  ])("rejects %s", async (bad) => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Source", "url");
    await expect(propertiesApi.updatePropertyValue(property.id, bad)).rejects.toMatchObject({
      status: 400,
    });
    const [stored] = (await propertiesApi.getPropertiesForPage(PAGE_ID)).filter(
      (p) => p.id === property.id,
    );
    expect(stored?.value).toBeNull();
  });

  it("rejects a value that is not a string", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Source", "url");
    await expect(propertiesApi.updatePropertyValue(property.id, 5)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("rejects options, which a URL does not have", async () => {
    const property = await propertiesApi.addProperty(PAGE_ID, "Source", "url");
    await expect(propertiesApi.updatePropertyOptions(property.id, ["a"])).rejects.toMatchObject(
      {
        status: 400,
      },
    );
  });
});

describe("relation properties", () => {
  /** The app seeds demo pages with links of their own; these tests look only at the edges a relation draws. */
  function propertyEdges() {
    return Object.values(mockDb.read().links).filter((link) => link.sourcePropertyId);
  }

  async function makeRows() {
    const row = await pagesApi.createPage({ workspaceId: "ws", parentId: null, title: "Task" });
    const a = await pagesApi.createPage({ workspaceId: "ws", parentId: null, title: "Alpha" });
    const b = await pagesApi.createPage({ workspaceId: "ws", parentId: null, title: "Beta" });
    const property = await propertiesApi.addProperty(row.id, "Project", "relation");
    return { row, a, b, property };
  }

  it("starts empty and has no choices of its own", async () => {
    const { property } = await makeRows();
    expect(property.value).toBeNull();
    expect(property.options).toBeUndefined();
    await expect(propertiesApi.updatePropertyOptions(property.id, ["x"])).rejects.toMatchObject(
      { status: 400 },
    );
  });

  it("stores the picked pages in the order they were picked", async () => {
    const { a, b, property } = await makeRows();
    const updated = await propertiesApi.updatePropertyValue(property.id, [b.id, a.id]);
    expect(updated.value).toEqual([b.id, a.id]);
  });

  it("keeps each page once and never the row's own page", async () => {
    const { row, a, property } = await makeRows();
    const updated = await propertiesApi.updatePropertyValue(property.id, [a.id, row.id, a.id]);
    expect(updated.value).toEqual([a.id]);
  });

  it("drops a page that does not exist, and stores null when nothing is left", async () => {
    const { a, property } = await makeRows();
    const kept = await propertiesApi.updatePropertyValue(property.id, ["page-nope", a.id]);
    expect(kept.value).toEqual([a.id]);
    const cleared = await propertiesApi.updatePropertyValue(property.id, ["page-nope"]);
    expect(cleared.value).toBeNull();
  });

  it("keeps the id of a page that is in the trash", async () => {
    const { a, property } = await makeRows();
    await pagesApi.deletePage(a.id);
    const updated = await propertiesApi.updatePropertyValue(property.id, [a.id]);
    expect(updated.value).toEqual([a.id]);
  });

  it.each([["page-a"], [5], [{ id: "x" }], [[1, 2]], [true]])(
    "rejects %j, which is not a list of page ids",
    async (bad) => {
      const { property } = await makeRows();
      await expect(
        propertiesApi.updatePropertyValue(property.id, bad as never),
      ).rejects.toMatchObject({ status: 400 });
    },
  );

  it("refuses a list longer than a relation may hold, and saves nothing", async () => {
    const { a, property } = await makeRows();
    await propertiesApi.updatePropertyValue(property.id, [a.id]);
    const db = mockDb.read();
    const ids = Array.from({ length: MAX_RELATION_PAGES + 1 }, (_, i) => `page-extra-${i}`);
    for (const id of ids) {
      db.pages[id] = { ...db.pages[a.id]!, id, title: id };
    }
    mockDb.write(db);

    await expect(propertiesApi.updatePropertyValue(property.id, ids)).rejects.toMatchObject({
      status: 400,
    });
    expect(mockDb.read().pageProperties[property.id]?.value).toEqual([a.id]);
  });

  describe("links", () => {
    it("draws one edge from the row to each page, so both show as backlinks", async () => {
      const { row, a, b, property } = await makeRows();
      await propertiesApi.updatePropertyValue(property.id, [a.id, b.id]);

      const edges = propertyEdges();
      expect(edges).toHaveLength(2);
      expect(edges.every((link) => link.sourcePageId === row.id)).toBe(true);
      expect(edges.every((link) => link.sourcePropertyId === property.id)).toBe(true);
      expect(edges.every((link) => link.sourceBlockId === undefined)).toBe(true);
      expect((await linksApi.getBacklinks(a.id)).map((r) => r.sourcePage.id)).toEqual([row.id]);
      expect((await linksApi.getBacklinks(b.id)).map((r) => r.sourcePage.id)).toEqual([row.id]);
    });

    it("replaces the edges when the value changes, and removes them when it is cleared", async () => {
      const { a, b, property } = await makeRows();
      await propertiesApi.updatePropertyValue(property.id, [a.id, b.id]);
      await propertiesApi.updatePropertyValue(property.id, [b.id]);
      expect(propertyEdges().map((l) => l.targetPageId)).toEqual([b.id]);

      await propertiesApi.updatePropertyValue(property.id, null);
      expect(propertyEdges()).toEqual([]);
    });

    it("removes the edges when the property is deleted", async () => {
      const { a, property } = await makeRows();
      await propertiesApi.updatePropertyValue(property.id, [a.id]);
      await propertiesApi.deleteProperty(property.id);
      expect(propertyEdges()).toEqual([]);
    });

    it("leaves the edges of other properties and of blocks alone", async () => {
      const { row, a, b, property } = await makeRows();
      const other = await propertiesApi.addProperty(row.id, "Related", "relation");
      await propertiesApi.updatePropertyValue(other.id, [b.id]);
      await linksApi.syncBlockLinks(row.id, "block-1", [a.id]);

      await propertiesApi.updatePropertyValue(property.id, [a.id]);
      await propertiesApi.updatePropertyValue(property.id, null);

      const targets = Object.values(mockDb.read().links)
        .filter((link) => link.sourcePropertyId || link.sourceBlockId === "block-1")
        .map((link) => `${link.sourcePropertyId ?? link.sourceBlockId}>${link.targetPageId}`)
        .sort();
      expect(targets).toEqual([`${other.id}>${b.id}`, `block-1>${a.id}`].sort());
    });

    it("hides the edge while the page is in the trash and brings it back on restore", async () => {
      const { a, property } = await makeRows();
      await propertiesApi.updatePropertyValue(property.id, [a.id]);

      const drawnByRelation = async () =>
        (await linksApi.listAllLinks()).filter((link) => link.sourcePropertyId);

      await pagesApi.deletePage(a.id);
      expect(await drawnByRelation()).toEqual([]);
      expect(mockDb.read().pageProperties[property.id]?.value).toEqual([a.id]);

      await pagesApi.restorePage(a.id);
      expect(await drawnByRelation()).toHaveLength(1);
    });
  });
});
