import { RecoveryScreen } from "@/components/RecoveryScreen";

/** The `fallback` for an `ErrorBoundary`. A module-level function, so that it is not
 * redefined as a component on every render of the boundary's parent. */
export function renderRecoveryScreen({ reset }: { reset: () => void }) {
  return <RecoveryScreen onRetry={reset} />;
}
