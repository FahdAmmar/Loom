import { Compass } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useT } from "@/i18n/useT";

export function NotFoundRoute() {
  const t = useT();
  useDocumentTitle(t("notFound.title"));
  return (
    <EmptyState
      as="h1"
      icon={<Compass className="size-5" />}
      title={t("notFound.title")}
      description={t("notFound.description")}
      action={
        <Button asChild size="sm" className="mt-2">
          <Link viewTransition to="/w/default">
            {t("common.backToWorkspace")}
          </Link>
        </Button>
      }
    />
  );
}
