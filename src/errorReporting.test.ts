import { afterEach, describe, expect, it, vi } from "vitest";

import { logCaughtError, logUncaughtError } from "./errorReporting";

afterEach(() => vi.restoreAllMocks());

describe("error reporting", () => {
  it("logs a caught render error with its component stack, to the console only", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("boom");

    logCaughtError(error, { componentStack: "\n    at Broken\n    at AppShell" });

    expect(log).toHaveBeenCalledTimes(1);
    const args = log.mock.calls[0];
    expect(args).toContain(error);
    expect(args.join(" ")).toContain("at Broken");
  });

  it("logs an uncaught render error the same way", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("boom");

    logUncaughtError(error, { componentStack: "\n    at Root" });

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]).toContain(error);
  });

  it("copes with a missing component stack and with a thrown non-error", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => logCaughtError("a string was thrown", {})).not.toThrow();
    expect(log).toHaveBeenCalledTimes(1);
  });
});
