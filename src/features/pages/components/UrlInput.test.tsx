import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UrlInput } from "@/features/pages/components/UrlInput";
import { expectNoA11yViolations } from "@/test/axe";
import { makeProperty } from "@/test/fixtures";

afterEach(cleanup);

function setup(value: string | null) {
  const onChange = vi.fn();
  const property = makeProperty({ key: "Source", type: "url", value });
  const view = render(<UrlInput property={property} onChange={onChange} />);
  return { onChange, ...view };
}

describe("UrlInput", () => {
  it("shows the host as a link that opens safely in a new tab", () => {
    setup("https://www.example.com/docs?a=1");
    const link = screen.getByRole("link", { name: "Open example.com" });
    expect(link).toHaveTextContent("example.com");
    expect(link).toHaveAttribute("href", "https://www.example.com/docs?a=1");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("never makes a link of a stored value that is not an http(s) address", () => {
    setup("javascript:alert(1)");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("javascript:alert(1)")).toBeInTheDocument();
  });

  it("shows an empty property as a field with a hint", () => {
    setup(null);
    expect(screen.getByRole("textbox", { name: "Source" })).toHaveAttribute(
      "placeholder",
      "Paste a link",
    );
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("saves a bare domain as a normalised https address on Enter", () => {
    const { onChange } = setup(null);
    const field = screen.getByRole("textbox", { name: "Source" });
    fireEvent.change(field, { target: { value: " example.com/a " } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("https://example.com/a");
  });

  it("saves when the field loses focus", () => {
    const { onChange } = setup(null);
    const field = screen.getByRole("textbox", { name: "Source" });
    fireEvent.change(field, { target: { value: "https://example.org" } });
    fireEvent.blur(field);
    expect(onChange).toHaveBeenCalledWith("https://example.org/");
  });

  it("refuses an unsafe address, says why, and keeps the field open", () => {
    const { onChange } = setup(null);
    const field = screen.getByRole("textbox", { name: "Source" });
    fireEvent.change(field, { target: { value: "javascript:alert(1)" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("http:// or https://");
    expect(field).toHaveAttribute("aria-invalid", "true");
  });

  it("clears the error as soon as the text changes", () => {
    setup(null);
    const field = screen.getByRole("textbox", { name: "Source" });
    fireEvent.change(field, { target: { value: "nope://x" } });
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.change(field, { target: { value: "example.com" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("edits a saved address through the pencil, and Escape leaves it unchanged", () => {
    const { onChange } = setup("https://example.com/");
    fireEvent.click(screen.getByRole("button", { name: "Edit link for Source" }));
    const field = screen.getByRole("textbox", { name: "Source" });
    expect(field).toHaveValue("https://example.com/");
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: "https://changed.dev" } });
    fireEvent.keyDown(field, { key: "Escape" });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Open example.com" })).toBeInTheDocument();
  });

  it("clears the property when the field is emptied", () => {
    const { onChange } = setup("https://example.com/");
    fireEvent.click(screen.getByRole("button", { name: "Edit link for Source" }));
    const field = screen.getByRole("textbox", { name: "Source" });
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("does not save again when nothing changed", () => {
    const { onChange } = setup("https://example.com/");
    fireEvent.click(screen.getByRole("button", { name: "Edit link for Source" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Source" }), { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("has no accessibility violations, with a link or with an error", async () => {
    const { container } = setup("https://example.com/");
    await expectNoA11yViolations(container);
    cleanup();
    const empty = setup(null);
    const field = screen.getByRole("textbox", { name: "Source" });
    fireEvent.change(field, { target: { value: "x://y" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await expectNoA11yViolations(empty.container);
  });
});
