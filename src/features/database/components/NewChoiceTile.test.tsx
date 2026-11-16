import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NewChoiceTile } from "@/features/database/components/NewChoiceTile";
import { MAX_OPTIONS } from "@/lib/properties";

afterEach(cleanup);

const button = () => screen.getByRole("button", { name: "New choice" });
const field = () => screen.getByRole("textbox", { name: "Name of the new choice" });
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add choice" }));

function setup(onAdd = vi.fn().mockResolvedValue(true), existing = ["Todo", "Done"]) {
  render(<NewChoiceTile existing={existing} onAdd={onAdd} />);
  return onAdd;
}

describe("NewChoiceTile", () => {
  it("is only a button until it is opened", () => {
    setup();

    expect(button()).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("opens a form with the field focused", () => {
    setup();

    fireEvent.click(button());

    expect(field()).toHaveFocus();
  });

  it("closes on Escape, forgets what was typed, and gives focus back to the button", () => {
    setup();
    fireEvent.click(button());
    type("Review");

    fireEvent.keyDown(field(), { key: "Escape" });

    expect(button()).toHaveFocus();
    fireEvent.click(button());
    expect(field()).toHaveValue("");
  });

  it("closes on Cancel without saving", () => {
    const onAdd = setup();
    fireEvent.click(button());
    type("Review");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("sends the cleaned names, and closes with focus back on the button once saved", async () => {
    const onAdd = setup();
    fireEvent.click(button());
    type("  Needs   review , Blocked");

    await act(async () => submit());

    expect(onAdd).toHaveBeenCalledWith(["Needs review", "Blocked"]);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
  });

  it("can be sent with Enter", async () => {
    const onAdd = setup();
    fireEvent.click(button());
    type("Review");

    await act(async () => {
      fireEvent.submit(field().closest("form")!);
    });

    expect(onAdd).toHaveBeenCalledWith(["Review"]);
  });

  it("refuses an empty name, and ties the message to the field", () => {
    const onAdd = setup();
    fireEvent.click(button());

    submit();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Type a name for the choice.");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAccessibleDescription("Type a name for the choice.");
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("refuses a name that is already a choice, whatever its case", () => {
    const onAdd = setup();
    fireEvent.click(button());
    type("todo");

    submit();

    expect(screen.getByRole("alert")).toHaveTextContent("This choice already exists.");
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("refuses names past the limit and says what the limit is", () => {
    const full = Array.from({ length: MAX_OPTIONS }, (_, index) => `Choice ${index}`);
    const onAdd = setup(undefined, full);
    fireEvent.click(button());
    type("One more");

    submit();

    expect(screen.getByRole("alert")).toHaveTextContent(
      `A property can have at most ${MAX_OPTIONS} choices.`,
    );
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("removes the message as soon as the text changes", () => {
    setup();
    fireEvent.click(button());
    submit();

    type("R");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(field()).not.toHaveAttribute("aria-invalid", "true");
  });

  it("cannot be sent twice while it is saving", async () => {
    let finish: (saved: boolean) => void = () => {};
    const onAdd = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    setup(onAdd);
    fireEvent.click(button());
    type("Review");

    submit();
    fireEvent.submit(field().closest("form")!);

    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Add choice" })).toBeDisabled();
    await act(async () => finish(true));
  });

  it("stays open with the text when saving fails, so it can be sent again", async () => {
    const onAdd = setup(vi.fn().mockResolvedValue(false));
    fireEvent.click(button());
    type("Review");

    await act(async () => submit());

    expect(field()).toHaveValue("Review");
    expect(screen.getByRole("button", { name: "Add choice" })).toBeEnabled();
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
