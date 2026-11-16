import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";

afterEach(() => {
  document.title = "Loom";
});

describe("useDocumentTitle", () => {
  it("sets the title and restores the base title on unmount", () => {
    const { unmount } = renderHook(() => useDocumentTitle("Tasks"));
    expect(document.title).toBe("Tasks — Loom");
    unmount();
    expect(document.title).toBe("Loom");
  });

  it("follows the screen name when it changes, for example after a rename", () => {
    const { rerender } = renderHook(({ name }) => useDocumentTitle(name), {
      initialProps: { name: "Old name" },
    });
    expect(document.title).toBe("Old name — Loom");
    rerender({ name: "New name" });
    expect(document.title).toBe("New name — Loom");
  });

  it("shows the base title while the name is not known", () => {
    renderHook(() => useDocumentTitle(null));
    expect(document.title).toBe("Loom");
  });

  it("lets the next screen replace the previous one without leaving a stale name", () => {
    const first = renderHook(() => useDocumentTitle("Graph"));
    first.unmount();
    renderHook(() => useDocumentTitle("Tags"));
    expect(document.title).toBe("Tags — Loom");
  });
});
