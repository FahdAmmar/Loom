import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./ErrorBoundary";

const INTERNAL_DETAIL = "Cannot read properties of undefined (reading 'secretField')";

function Bomb({ explode }: { explode: boolean }) {
  if (explode) throw new Error(INTERNAL_DETAIL);
  return <p>All good</p>;
}

beforeEach(() => {
  // React reports every caught render error to the console; the tests assert on behaviour.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ErrorBoundary", () => {
  it("renders its children while nothing throws", () => {
    render(
      <ErrorBoundary fallback={<p>Fallback</p>}>
        <Bomb explode={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("All good")).toBeInTheDocument();
    expect(screen.queryByText("Fallback")).not.toBeInTheDocument();
  });

  it("shows the fallback instead of a blank screen when a child throws", () => {
    render(
      <ErrorBoundary fallback={<p>Fallback</p>}>
        <Bomb explode />
      </ErrorBoundary>,
    );
    expect(screen.getByText("Fallback")).toBeInTheDocument();
    expect(screen.queryByText("All good")).not.toBeInTheDocument();
  });

  it("does not put the error's text or stack into the page", () => {
    const { container } = render(
      <ErrorBoundary fallback={<p>Fallback</p>}>
        <Bomb explode />
      </ErrorBoundary>,
    );
    expect(container).not.toHaveTextContent("secretField");
    expect(container).not.toHaveTextContent("Cannot read properties");
    expect(container).not.toHaveTextContent(/\bat\s+\S+\s*\(/);
  });

  it("reports the error and the component stack to onError, once", () => {
    const onError = vi.fn();
    render(
      <ErrorBoundary fallback={<p>Fallback</p>} onError={onError}>
        <Bomb explode />
      </ErrorBoundary>,
    );
    expect(onError).toHaveBeenCalledTimes(1);
    const [error, info] = onError.mock.calls[0] as [Error, { componentStack?: string | null }];
    expect(error.message).toBe(INTERNAL_DETAIL);
    expect(info.componentStack).toContain("Bomb");
  });

  it("hands the fallback a reset that renders the children again", () => {
    let explode = true;
    function Flaky() {
      return <Bomb explode={explode} />;
    }
    render(
      <ErrorBoundary
        fallback={({ reset }) => (
          <button type="button" onClick={reset}>
            Try again
          </button>
        )}
      >
        <Flaky />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();

    explode = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(screen.getByText("All good")).toBeInTheDocument();
  });

  it("shows the fallback again when the retry fails too", () => {
    render(
      <ErrorBoundary
        fallback={({ reset }) => (
          <button type="button" onClick={reset}>
            Try again
          </button>
        )}
      >
        <Bomb explode />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  describe("resetKeys", () => {
    function Harness({
      children,
    }: {
      children: (key: string, setKey: () => void) => ReactNode;
    }) {
      const [key, setKey] = useState("a");
      return <>{children(key, () => setKey("b"))}</>;
    }

    it("resets by itself when a key changes, e.g. when the person navigates away", () => {
      let explode = true;
      render(
        <Harness>
          {(key, next) => (
            <>
              <button type="button" onClick={next}>
                Next
              </button>
              <ErrorBoundary fallback={<p>Fallback</p>} resetKeys={[key]}>
                <Bomb explode={explode} />
              </ErrorBoundary>
            </>
          )}
        </Harness>,
      );
      expect(screen.getByText("Fallback")).toBeInTheDocument();

      explode = false;
      fireEvent.click(screen.getByRole("button", { name: "Next" }));

      expect(screen.getByText("All good")).toBeInTheDocument();
    });

    it("stays on the fallback when the keys are unchanged, even as a new array", () => {
      function Rerender() {
        const [, setTick] = useState(0);
        return (
          <>
            <button type="button" onClick={() => setTick((n) => n + 1)}>
              Rerender
            </button>
            <ErrorBoundary fallback={<p>Fallback</p>} resetKeys={["same"]}>
              <Bomb explode />
            </ErrorBoundary>
          </>
        );
      }
      render(<Rerender />);

      fireEvent.click(screen.getByRole("button", { name: "Rerender" }));

      expect(screen.getByText("Fallback")).toBeInTheDocument();
    });
  });
});
