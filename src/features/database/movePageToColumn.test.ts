import { describe, expect, it, vi } from "vitest";

import { movePageToColumn, type MovePageDeps } from "@/features/database/movePageToColumn";
import { makeProperty } from "@/test/fixtures";
import type { PageProperty } from "@/types/entities";

/** A fake API plus a list of properties that behaves like the parent's state. */
function setup(initial: PageProperty[], overrides: Partial<MovePageDeps> = {}) {
  let list = initial;
  const addProperty = vi.fn(async (pageId: string, key: string) =>
    makeProperty({ id: `new-${pageId}`, pageId, key, value: null }),
  );
  const updatePropertyValue = vi.fn(async (id: string, value: PageProperty["value"]) => ({
    ...list.find((property) => property.id === id)!,
    value,
  }));
  const deps: MovePageDeps = {
    getProperties: () => list,
    setProperties: (next) => {
      list = next;
    },
    addProperty,
    updatePropertyValue,
    ...overrides,
  };
  return { deps, addProperty, updatePropertyValue, current: () => list };
}

const own = (pageId: string, value: string | null, options?: string[]) =>
  makeProperty({ id: `p-${pageId}`, pageId, key: "Status", value, options });

describe("movePageToColumn", () => {
  it("sets the value of the property the page already has", async () => {
    const { deps, addProperty, updatePropertyValue, current } = setup([own("a", "Todo")]);

    await movePageToColumn("a", "Status", "Done", deps);

    expect(addProperty).not.toHaveBeenCalled();
    expect(updatePropertyValue).toHaveBeenCalledWith("p-a", "Done");
    expect(current()[0].value).toBe("Done");
  });

  it("creates the property first when the page has none, then sets it", async () => {
    const { deps, addProperty, updatePropertyValue, current } = setup([own("b", "Todo")]);
    const order: string[] = [];
    addProperty.mockImplementation(async (pageId, key) => {
      order.push("add");
      return makeProperty({ id: "new-a", pageId, key, value: null });
    });
    updatePropertyValue.mockImplementation(async (id, value) => {
      order.push("set");
      return makeProperty({ id, pageId: "a", key: "Status", value });
    });

    await movePageToColumn("a", "Status", "Done", deps);

    expect(order).toEqual(["add", "set"]);
    expect(addProperty).toHaveBeenCalledWith("a", "Status", "select", undefined);
    expect(current().find((property) => property.pageId === "a")?.value).toBe("Done");
  });

  it("gives the new property the choices the board shows when other pages have their own", async () => {
    const { deps, addProperty } = setup([own("b", "Todo", ["Todo", "Done"])]);

    await movePageToColumn("a", "Status", "Done", deps);

    expect(addProperty).toHaveBeenCalledWith("a", "Status", "select", ["Todo", "Done"]);
  });

  it("does nothing when a page without the property is moved to no value", async () => {
    const { deps, addProperty, updatePropertyValue } = setup([]);

    await movePageToColumn("a", "Status", null, deps);

    expect(addProperty).not.toHaveBeenCalled();
    expect(updatePropertyValue).not.toHaveBeenCalled();
  });

  it("clears the value when moved to no value", async () => {
    const { deps, updatePropertyValue, current } = setup([own("a", "Todo")]);

    await movePageToColumn("a", "Status", null, deps);

    expect(updatePropertyValue).toHaveBeenCalledWith("p-a", null);
    expect(current()[0].value).toBeNull();
  });

  it("does nothing when the page is already in that column", async () => {
    const { deps, updatePropertyValue } = setup([own("a", "Todo"), own("b", null)]);

    await movePageToColumn("a", "Status", "Todo", deps);
    await movePageToColumn("b", "Status", null, deps);

    expect(updatePropertyValue).not.toHaveBeenCalled();
  });

  describe("when saving fails", () => {
    it("leaves the properties as they were and rejects, for a page that had the property", async () => {
      const start = [own("a", "Todo")];
      const failure = new Error("offline");
      const { deps, current } = setup(start, {
        updatePropertyValue: vi.fn(async () => {
          throw failure;
        }),
      });

      await expect(movePageToColumn("a", "Status", "Done", deps)).rejects.toBe(failure);

      expect(current()).toEqual(start);
    });

    it("leaves the properties as they were when the property could not be created", async () => {
      const failure = new Error("full");
      const { deps, current, updatePropertyValue } = setup([], {
        addProperty: vi.fn(async () => {
          throw failure;
        }),
      });

      await expect(movePageToColumn("a", "Status", "Done", deps)).rejects.toBe(failure);

      expect(current()).toEqual([]);
      expect(updatePropertyValue).not.toHaveBeenCalled();
    });

    it("keeps a property that was created even though setting it failed", async () => {
      const failure = new Error("offline");
      const { deps, current } = setup([], {
        updatePropertyValue: vi.fn(async () => {
          throw failure;
        }),
      });

      await expect(movePageToColumn("a", "Status", "Done", deps)).rejects.toBe(failure);

      // It exists in storage with no value, so the list must know it; a second try then only sets it.
      expect(current()).toEqual([expect.objectContaining({ id: "new-a", value: null })]);
    });
  });

  it("builds on the list as it is after waiting, not as it was when the move began", async () => {
    // Another save lands while this one waits for the API; its change must not be undone.
    let list: PageProperty[] = [own("a", "Todo"), own("b", "Todo")];
    const deps: MovePageDeps = {
      getProperties: () => list,
      setProperties: (next) => {
        list = next;
      },
      addProperty: vi.fn(),
      updatePropertyValue: vi.fn(async (id, value) => {
        list = list.map((property) =>
          property.id === "p-b" ? { ...property, value: "Done" } : property,
        );
        return { ...own("a", "Todo"), id, value };
      }),
    };

    await movePageToColumn("a", "Status", "Doing", deps);

    expect(list.map((property) => property.value)).toEqual(["Doing", "Done"]);
  });

  it("is safe to run twice in a row for a page without the property (no second property)", async () => {
    const { deps, addProperty } = setup([]);

    await movePageToColumn("a", "Status", "Done", deps);
    await movePageToColumn("a", "Status", "Doing", deps);

    expect(addProperty).toHaveBeenCalledTimes(1);
  });
});
