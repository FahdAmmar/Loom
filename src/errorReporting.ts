// The app is local-first, so a render error is logged to the console and nowhere else.
// React 19 reports every error through the root's `onCaughtError` (an error boundary
// handled it) and `onUncaughtError` (nothing did); the boundaries themselves stay quiet
// so that each error is logged once.

interface RenderErrorInfo {
  componentStack?: string;
}

export function logCaughtError(error: unknown, info: RenderErrorInfo): void {
  console.error(
    "Loom: a page failed to render and was replaced by the recovery screen.",
    error,
    info.componentStack ?? "",
  );
}

export function logUncaughtError(error: unknown, info: RenderErrorInfo): void {
  console.error(
    "Loom: an error was not handled by any error boundary.",
    error,
    info.componentStack ?? "",
  );
}
