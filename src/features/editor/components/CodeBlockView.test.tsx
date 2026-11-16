import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { CodeBlockView } from "@/features/editor/components/CodeBlockView";
import { expectNoA11yViolations } from "@/test/axe";

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

function renderBlock(props: Partial<React.ComponentProps<typeof CodeBlockView>> = {}) {
  const onChange = vi.fn();
  const view = render(
    <ToastProvider>
      <CodeBlockView
        blockId="b1"
        code={"first\nsecond\nthird"}
        onChange={onChange}
        onBackspaceEmpty={() => {}}
        {...props}
      />
    </ToastProvider>,
  );
  return { onChange, ...view };
}

beforeEach(() => setClipboard(undefined));
afterEach(cleanup);

describe("CodeBlockView — copy", () => {
  it("copies the code and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    renderBlock();
    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
    expect(writeText).toHaveBeenCalledWith("first\nsecond\nthird");
    expect(await screen.findByText("Code copied")).toBeTruthy();
  });

  it("says so when the browser refuses", async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
    renderBlock();
    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
    expect(await screen.findByText("Couldn't copy the code.")).toBeTruthy();
  });

  it("is disabled while the block is empty", () => {
    renderBlock({ code: "" });
    expect(
      (screen.getByRole("button", { name: "Copy code" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});

describe("CodeBlockView — line numbers and wrapping", () => {
  it("shows no gutter by default and wraps lines", () => {
    renderBlock();
    expect(screen.queryByTestId("code-gutter")).toBeNull();
    const wrap = screen.getByRole("button", { name: "Wrap long lines" });
    expect(wrap.getAttribute("aria-pressed")).toBe("true");
  });

  it("numbers every line, including a trailing empty one", () => {
    renderBlock({ code: "a\nb\n", showLineNumbers: true });
    expect(screen.getByTestId("code-gutter").textContent).toBe("1\n2\n3");
  });

  it("turns line numbers on and sends the whole content, not just the change", () => {
    const { onChange } = renderBlock({ language: "python" });
    fireEvent.click(screen.getByRole("button", { name: "Line numbers" }));
    expect(onChange).toHaveBeenCalledWith({
      code: "first\nsecond\nthird",
      language: "python",
      showLineNumbers: true,
      wrap: true,
    });
  });

  it("turns wrapping off and back on", () => {
    const { onChange } = renderBlock();
    fireEvent.click(screen.getByRole("button", { name: "Wrap long lines" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ wrap: false }));
  });

  it("does not wrap while line numbers are shown, and says why", () => {
    renderBlock({ showLineNumbers: true });
    const wrap = screen.getByRole("button", { name: "Wrap long lines" }) as HTMLButtonElement;
    expect(wrap.disabled).toBe(true);
    expect(wrap.getAttribute("aria-pressed")).toBe("false");
    expect(wrap.title).toBe("Lines do not wrap while line numbers are shown");
    expect(screen.getByLabelText("Code block").getAttribute("wrap")).toBe("off");
  });

  it("keeps the options while typing and while indenting with Tab", () => {
    const { onChange } = renderBlock({ code: "x", showLineNumbers: true, wrap: false });
    const textarea = screen.getByLabelText("Code block");
    fireEvent.change(textarea, { target: { value: "xy" } });
    expect(onChange).toHaveBeenLastCalledWith({
      code: "xy",
      language: undefined,
      showLineNumbers: true,
      wrap: false,
    });

    fireEvent.keyDown(textarea, { key: "Tab" });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ showLineNumbers: true, wrap: false }),
    );
  });
});

describe("CodeBlockView — language picker", () => {
  it("shows friendly names and lists the added languages", () => {
    renderBlock();
    const picker = screen.getByLabelText("Code language");
    const labels = Array.from(picker.querySelectorAll("option")).map((o) => o.textContent);
    expect(labels).toContain("Plain text");
    expect(labels).toContain("C#");
    expect(labels).toContain("Dockerfile");
    expect(labels).toContain("JavaScript");
    expect(labels).not.toContain("javascript");
  });

  it("keeps the other options when the language changes", () => {
    const { onChange } = renderBlock({ showLineNumbers: true, wrap: false });
    fireEvent.change(screen.getByLabelText("Code language"), { target: { value: "rust" } });
    expect(onChange).toHaveBeenCalledWith({
      code: "first\nsecond\nthird",
      language: "rust",
      showLineNumbers: true,
      wrap: false,
    });
  });

  it("shows an alias such as yml as the language it stands for", () => {
    renderBlock({ language: "yml" });
    expect((screen.getByLabelText("Code language") as HTMLSelectElement).value).toBe("yaml");
  });
});

describe("CodeBlockView — accessibility", () => {
  it("has no violations with the options off and on", async () => {
    const off = renderBlock({ language: "javascript" });
    await waitFor(() =>
      expect(off.container.querySelector(".hljs-keyword, code")).not.toBeNull(),
    );
    await expectNoA11yViolations(off.container);
    off.unmount();

    const on = renderBlock({ showLineNumbers: true, wrap: false });
    await expectNoA11yViolations(on.container);
  });
});
