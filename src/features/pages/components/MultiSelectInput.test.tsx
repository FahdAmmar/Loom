import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MultiSelectInput } from "@/features/pages/components/MultiSelectInput";
import { expectNoA11yViolations } from "@/test/axe";
import { makeProperty } from "@/test/fixtures";
import type { PageProperty } from "@/types/entities";

afterEach(cleanup);

function setup(overrides: Partial<PageProperty> = {}) {
  const onChange = vi.fn();
  const property = makeProperty({
    key: "Tags",
    type: "multiSelect",
    options: ["Work", "Home", "Play"],
    value: null,
    ...overrides,
  });
  const view = render(<MultiSelectInput property={property} onChange={onChange} />);
  return { onChange, ...view };
}

function openMenu(name: string | RegExp) {
  fireEvent.keyDown(screen.getByRole("button", { name }), { key: "ArrowDown" });
}

describe("MultiSelectInput", () => {
  it("shows the chosen options as chips, in the options' order", () => {
    setup({ value: ["Play", "Work"] });
    const trigger = screen.getByRole("button", { name: /Choices for Tags/ });
    expect(trigger).toHaveTextContent("WorkPlay");
  });

  it("names the property and the current choices for a screen reader", () => {
    setup({ value: ["Work", "Home"] });
    expect(
      screen.getByRole("button", { name: "Choices for Tags: Work, Home" }),
    ).toBeInTheDocument();
  });

  it("says it is empty when nothing is chosen", () => {
    setup();
    expect(screen.getByRole("button", { name: "Choices for Tags" })).toHaveTextContent("Empty");
  });

  it("does not show a choice that was removed from the options", () => {
    setup({ value: ["Work", "Gone"] });
    expect(screen.getByRole("button", { name: /Choices for Tags/ })).not.toHaveTextContent(
      "Gone",
    );
  });

  it("lists every option as a checkbox, with the chosen ones checked", () => {
    setup({ value: ["Home"] });
    openMenu(/Choices for Tags/);
    expect(screen.getAllByRole("menuitemcheckbox")).toHaveLength(3);
    expect(screen.getByRole("menuitemcheckbox", { name: "Home" })).toBeChecked();
    expect(screen.getByRole("menuitemcheckbox", { name: "Work" })).not.toBeChecked();
  });

  it("saves a switched-on choice in the options' order", () => {
    const { onChange } = setup({ value: ["Play"] });
    openMenu(/Choices for Tags/);
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Work" }));
    expect(onChange).toHaveBeenCalledWith(["Work", "Play"]);
  });

  it("saves null when the last choice is switched off", () => {
    const { onChange } = setup({ value: ["Home"] });
    openMenu(/Choices for Tags/);
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Home" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("offers the shared preset when the property has no options of its own", () => {
    setup({ options: undefined });
    openMenu(/Choices for Tags/);
    expect(screen.getByRole("menuitemcheckbox", { name: "In progress" })).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    const { container } = setup({ value: ["Work"] });
    await expectNoA11yViolations(container);
  });
});
