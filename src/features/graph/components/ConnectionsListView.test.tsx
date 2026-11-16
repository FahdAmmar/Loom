import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { ConnectionsListView } from "./ConnectionsListView";
import type { Page } from "@/types/entities";

const page = (id: string, title: string) => ({ id, title }) as Page;

const pagesById = {
  a: page("a", "المَدرَسة"),
  b: page("b", "Café Notes"),
  c: page("c", "Journal"),
};

function mount(query: string) {
  return render(
    <MemoryRouter>
      <ConnectionsListView
        pagesById={pagesById}
        links={[]}
        query={query}
        activeTagId={null}
        tagIdsByPage={new Map()}
      />
    </MemoryRouter>,
  );
}

const listedTitles = () =>
  screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);

afterEach(cleanup);

describe("ConnectionsListView — title filter", () => {
  it("lists every page when the query is empty", () => {
    mount("");
    expect(listedTitles()).toHaveLength(3);
  });

  it("finds an Arabic title typed without diacritics and with ha for ta marbuta", () => {
    mount("مدرسه");
    expect(listedTitles()).toEqual(["المَدرَسة"]);
  });

  it("ignores case and Latin accents", () => {
    mount("CAFE");
    expect(listedTitles()).toEqual(["Café Notes"]);
  });
});
