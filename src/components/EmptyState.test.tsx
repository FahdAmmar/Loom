import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { EmptyState } from "@/components/EmptyState";

afterEach(cleanup);

describe("EmptyState", () => {
  it("renders its title as a level 2 heading by default", () => {
    render(<EmptyState icon={null} title="Nothing here" description="Add something." />);

    expect(screen.getByRole("heading", { level: 2, name: "Nothing here" })).toBeInTheDocument();
  });

  it("renders a level 1 heading when it is the whole page", () => {
    render(
      <EmptyState as="h1" icon={null} title="Trash is empty" description="Nothing deleted." />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Trash is empty" }),
    ).toBeInTheDocument();
  });
});
