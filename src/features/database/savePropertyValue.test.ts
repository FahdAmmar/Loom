import { describe, expect, it, vi } from "vitest";

import {
  savePropertyValue,
  type SavePropertyDeps,
} from "@/features/database/savePropertyValue";
import { makeProperty } from "@/test/fixtures";
import type { PageProperty } from "@/types/entities";

function setup(initial: PageProperty[]) {
  let list = initial;
  const addProperty = vi.fn(async (pageId: string, key: string, type: PageProperty["type"]) =>
    makeProperty({ id: `new-${pageId}`, pageId, key, type, value: null }),
  );
  const updatePropertyValue = vi.fn(async (id: string, value: PageProperty["value"]) => ({
    ...list.find((property) => property.id === id)!,
    value,
  }));
  const deps: SavePropertyDeps = {
    getProperties: () => list,
    setProperties: (next) => {
      list = next;
    },
    addProperty,
    updatePropertyValue,
  };
  return { deps, addProperty, updatePropertyValue, current: () => list };
}

const due = (pageId: string, value: string | null) =>
  makeProperty({ id: `due-${pageId}`, pageId, key: "Due", type: "date", value });

describe("savePropertyValue", () => {
  it("sets the date of the property the page already has", async () => {
    const { deps, addProperty, updatePropertyValue, current } = setup([due("a", "2026-10-05")]);

    await savePropertyValue("a", "Due", "date", "2026-10-09", deps);

    expect(addProperty).not.toHaveBeenCalled();
    expect(updatePropertyValue).toHaveBeenCalledWith("due-a", "2026-10-09");
    expect(current()[0].value).toBe("2026-10-09");
  });

  it("creates a property of the asked type first when the page has none", async () => {
    const { deps, addProperty, current } = setup([due("b", "2026-10-05")]);

    await savePropertyValue("a", "Due", "date", "2026-10-09", deps);

    expect(addProperty).toHaveBeenCalledWith("a", "Due", "date", undefined);
    expect(current().map((p) => [p.pageId, p.type, p.value])).toEqual([
      ["b", "date", "2026-10-05"],
      ["a", "date", "2026-10-09"],
    ]);
  });

  it("clears a date by saving null", async () => {
    const { deps, current } = setup([due("a", "2026-10-05")]);

    await savePropertyValue("a", "Due", "date", null, deps);

    expect(current()[0].value).toBeNull();
  });

  it("does nothing when the value would not change", async () => {
    const { deps, addProperty, updatePropertyValue } = setup([due("a", "2026-10-05")]);

    await savePropertyValue("a", "Due", "date", "2026-10-05", deps);
    await savePropertyValue("z", "Due", "date", null, deps);

    expect(addProperty).not.toHaveBeenCalled();
    expect(updatePropertyValue).not.toHaveBeenCalled();
  });

  it("passes the choices a new select property should start with", async () => {
    const { deps, addProperty } = setup([]);

    await savePropertyValue("a", "Status", "select", "Done", deps, () => ["Todo", "Done"]);

    expect(addProperty).toHaveBeenCalledWith("a", "Status", "select", ["Todo", "Done"]);
  });

  it("leaves the list as it was when the save fails, and rejects", async () => {
    const { deps, updatePropertyValue, current } = setup([due("a", "2026-10-05")]);
    updatePropertyValue.mockRejectedValueOnce(new Error("offline"));

    await expect(savePropertyValue("a", "Due", "date", "2026-10-09", deps)).rejects.toThrow(
      "offline",
    );

    expect(current()[0].value).toBe("2026-10-05");
  });

  it("keeps a property it created even when it could not fill it", async () => {
    const { deps, updatePropertyValue, current } = setup([]);
    updatePropertyValue.mockRejectedValueOnce(new Error("offline"));

    await expect(savePropertyValue("a", "Due", "date", "2026-10-09", deps)).rejects.toThrow();

    expect(current().map((p) => [p.pageId, p.value])).toEqual([["a", null]]);
  });

  it("works on the newest list when another save finished while it was creating", async () => {
    const { deps, addProperty, current } = setup([]);
    addProperty.mockImplementationOnce(async (pageId, key, type) => {
      deps.setProperties([...deps.getProperties(), due("other", "2026-10-01")]);
      return makeProperty({ id: "new-a", pageId, key, type, value: null });
    });

    await savePropertyValue("a", "Due", "date", "2026-10-09", deps);

    expect(current().map((p) => p.pageId)).toEqual(["other", "a"]);
  });
});
