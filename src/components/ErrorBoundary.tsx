import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryApi {
  /** Renders the children again, e.g. for a "Try again" button. */
  reset: () => void;
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode | ((api: ErrorBoundaryApi) => ReactNode);
  /** The boundary tries its children again when any of these change (the current
   * location, say), so leaving a broken page needs no button. */
  resetKeys?: readonly unknown[];
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  failed: boolean;
}

function sameKeys(a: readonly unknown[] = [], b: readonly unknown[] = []): boolean {
  return a.length === b.length && a.every((key, index) => Object.is(key, b[index]));
}

/**
 * Keeps a render error from blanking the whole UI. React only supports error
 * boundaries as classes, so this is the one class component in the app. The error
 * itself is passed to `onError` for logging and never rendered: the fallback decides
 * what the person sees.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  /** The keys in effect when the children last threw, so that only a *change* resets. */
  private keysAtFailure: readonly unknown[] | undefined;

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.keysAtFailure = this.props.resetKeys;
    this.props.onError?.(error, info);
  }

  componentDidUpdate(): void {
    if (this.state.failed && !sameKeys(this.keysAtFailure, this.props.resetKeys)) this.reset();
  }

  reset = (): void => {
    this.setState({ failed: false });
  };

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { fallback } = this.props;
    return typeof fallback === "function" ? fallback({ reset: this.reset }) : fallback;
  }
}
