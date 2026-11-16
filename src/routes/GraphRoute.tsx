import { lazy, Suspense } from "react";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useT } from "@/i18n/useT";

const GraphView = lazy(() =>
  import("@/features/graph/components/GraphView").then((m) => ({ default: m.GraphView })),
);

export function GraphRoute() {
  const t = useT();
  useDocumentTitle(t("nav.graph"));
  return (
    <div className="h-full w-full">
      <h1 className="sr-only">{t("nav.graph")}</h1>
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center" aria-hidden="true">
            <div className="bg-muted size-16 animate-pulse rounded-full" />
          </div>
        }
      >
        <GraphView />
      </Suspense>
    </div>
  );
}
