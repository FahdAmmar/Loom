import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "./AppShell";
import { useOnboardingStore } from "@/stores/useOnboardingStore";
import { useSearchStore } from "@/stores/useSearchStore";

// The real palette (and the search library behind it) is covered by its own tests; here it is a marker.
vi.mock("@/features/search/components/CommandPalette", () => ({
  CommandPalette: () => <div data-testid="command-palette" />,
}));

// The shell warms the editor chunk when idle; the test has no use for the real editor.
vi.mock("@/features/editor/components/Editor", () => ({ Editor: () => null }));

let explode = true;

function Broken() {
  if (explode) throw new Error("Cannot read properties of undefined (reading 'secretField')");
  return <p>Recovered page</p>;
}

function GoToFine() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate("/fine")}>
      Go to the fine page
    </button>
  );
}

function renderShell() {
  return render(
    <MemoryRouter initialEntries={["/broken"]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/broken" element={<Broken />} />
          <Route path="/fine" element={<p>Fine page</p>} />
        </Route>
      </Routes>
      <GoToFine />
    </MemoryRouter>,
  );
}

// jsdom has neither media queries nor modal <dialog>s, both of which the shell uses.
beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof matchMedia;
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  useOnboardingStore.setState({ hasSeenTour: true, isOpen: false });
  useSearchStore.setState({ isCommandPaletteOpen: false });
  explode = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppShell", () => {
  it("replaces only the page with the recovery screen when a route crashes", async () => {
    renderShell();

    const main = await screen.findByRole("main");
    expect(within(main).getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    // The shell around it is still there, so the person can navigate away.
    expect(await screen.findByRole("link", { name: "Welcome to Loom" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search" })).toBeInTheDocument();
  });

  it("does not show the error's text anywhere", async () => {
    renderShell();
    await screen.findByRole("heading", { name: "Something went wrong" });
    expect(document.body).not.toHaveTextContent("secretField");
  });

  it("shows the page again after Try again, once the cause is gone", async () => {
    renderShell();
    await screen.findByRole("heading", { name: "Something went wrong" });

    explode = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Recovered page")).toBeInTheDocument();
  });

  it("shows the next page when the person navigates away from the crash", async () => {
    renderShell();
    await screen.findByRole("heading", { name: "Something went wrong" });

    fireEvent.click(screen.getByRole("button", { name: "Go to the fine page" }));

    expect(await screen.findByText("Fine page")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Something went wrong" }),
    ).not.toBeInTheDocument();
  });

  it("loads the command palette on first open when the person asked to save data", async () => {
    Object.defineProperty(navigator, "connection", {
      value: { saveData: true },
      configurable: true,
    });
    try {
      renderShell();
      await screen.findByRole("main");
      expect(screen.queryByTestId("command-palette")).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Search" }));

      expect(await screen.findByTestId("command-palette")).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(navigator, "connection");
    }
  });

  it("mounts the command palette once the browser is idle, before anyone opens it", async () => {
    renderShell();
    await screen.findByRole("main");

    expect(
      await screen.findByTestId("command-palette", {}, { timeout: 2000 }),
    ).toBeInTheDocument();
  });
});
