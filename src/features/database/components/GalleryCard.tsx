import { Link } from "react-router";

import { useT } from "@/i18n/useT";
import { coverBackground } from "@/lib/covers";
import type { Page } from "@/types/entities";

interface GalleryCardProps {
  page: Page;
  /** The chosen extra properties, already written out ("Owner: Sara"). */
  details: string[];
}

/** One page of a gallery: a link to it, with its cover, icon, title and chosen properties. */
export function GalleryCard({ page, details }: GalleryCardProps) {
  const t = useT();
  const cover = coverBackground(page.cover);

  return (
    <li className="break-inside-avoid">
      <Link
        viewTransition
        to={`/w/${page.workspaceId}/p/${page.id}`}
        className="border-border bg-card text-card-foreground hover:bg-accent/40 focus-visible:ring-ring flex h-full flex-col overflow-hidden rounded-lg border shadow-xs outline-none focus-visible:ring-2"
      >
        {cover && (
          <span
            aria-hidden="true"
            className="h-20 w-full shrink-0"
            style={{ background: cover }}
          />
        )}
        <span className="flex flex-col gap-2 p-3">
          <span
            className="text-foreground flex items-start gap-1.5 text-sm font-medium"
            dir="auto"
          >
            {page.icon && <span aria-hidden="true">{page.icon}</span>}
            <span className="min-w-0 break-words">{page.title || t("common.untitled")}</span>
          </span>
          {details.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {details.map((detail) => (
                <span
                  key={detail}
                  dir="auto"
                  className="bg-muted text-muted-foreground max-w-full truncate rounded-full px-2 py-0.5 text-xs"
                >
                  {detail}
                </span>
              ))}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
