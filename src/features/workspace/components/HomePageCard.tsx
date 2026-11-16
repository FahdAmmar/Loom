import { FileText } from "lucide-react";
import { Link } from "react-router";

import { tabLinkProps } from "@/hooks/tabLinkProps";
import { useT } from "@/i18n/useT";
import type { Page } from "@/types/entities";

interface HomePageCardProps {
  page: Page;
  workspaceId: string;
  /** Already formatted, for example "3 hours ago". Left out when unknown. */
  edited?: string;
}

export function HomePageCard({ page, workspaceId, edited }: HomePageCardProps) {
  const t = useT();
  const path = `/w/${workspaceId}/p/${page.id}`;

  return (
    <Link
      viewTransition
      to={path}
      {...tabLinkProps(path)}
      className="border-border bg-card hover:bg-accent flex min-w-0 items-start gap-3 rounded-xl border p-3 transition-colors"
    >
      <span
        aria-hidden="true"
        className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg text-base"
      >
        {page.icon ? page.icon : <FileText className="size-4" />}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          dir="auto"
          className="text-foreground line-clamp-2 text-sm font-medium break-words"
        >
          {page.title || t("common.untitled")}
        </span>
        {edited && (
          <span className="text-text-faint text-xs">{t("home.edited", { time: edited })}</span>
        )}
      </span>
    </Link>
  );
}
