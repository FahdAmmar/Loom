import { FileText, Plus, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { RelationPickerDialog } from "@/features/pages/components/RelationPickerDialog";
import { useT } from "@/i18n/useT";
import { readRelationIds } from "@/lib/relations";
import { usePageStore } from "@/stores/usePageStore";
import type { PageProperty } from "@/types/entities";

interface RelationInputProps {
  property: PageProperty;
  onChange: (value: string[] | null) => void;
}

const CHIP_BUTTON =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-6 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2";

/** The pages a property points at, as chips that open the page, with a button to pick more. */
export function RelationInput({ property, onChange }: RelationInputProps) {
  const t = useT();
  const pagesById = usePageStore((state) => state.pagesById);
  const hasLoaded = usePageStore((state) => state.hasLoaded);
  const [isPicking, setPicking] = useState(false);
  const ids = readRelationIds(property.value);

  function change(next: readonly string[]) {
    onChange(next.length > 0 ? [...next] : null);
  }

  const pickLabel = t("relation.choose", { name: property.key });

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {/* Until the page list has loaded, a page cannot be told from a missing one. */}
      {hasLoaded &&
        ids.map((id) => {
          const page = Object.hasOwn(pagesById, id) ? pagesById[id] : undefined;
          const title = page ? page.title || t("common.untitled") : t("relation.unavailable");
          return (
            <span
              key={id}
              className="bg-muted text-muted-foreground inline-flex max-w-full items-center rounded-full ps-2 text-xs"
            >
              {page ? (
                <Link
                  viewTransition
                  to={`/w/${page.workspaceId}/p/${page.id}`}
                  className="focus-visible:ring-ring flex min-w-0 items-center gap-1 rounded py-0.5 outline-none hover:underline focus-visible:ring-2"
                >
                  <span aria-hidden="true" className="shrink-0">
                    {page.icon ?? <FileText className="size-3" />}
                  </span>
                  <span dir="auto" className="truncate">
                    {title}
                  </span>
                </Link>
              ) : (
                <span className="py-0.5 italic">{title}</span>
              )}
              <button
                type="button"
                aria-label={
                  page ? t("relation.removePage", { title }) : t("relation.removeUnavailable")
                }
                onClick={() => change(ids.filter((other) => other !== id))}
                className={CHIP_BUTTON}
              >
                <X className="size-3" />
              </button>
            </span>
          );
        })}
      <button
        type="button"
        aria-label={pickLabel}
        onClick={() => setPicking(true)}
        className="text-text-faint hover:text-foreground focus-visible:ring-ring flex min-h-6 items-center gap-1 rounded px-1 text-sm outline-none focus-visible:ring-2"
      >
        {ids.length === 0 ? (
          <span>{t("properties.empty")}</span>
        ) : (
          <Plus className="size-3.5" />
        )}
      </button>
      <RelationPickerDialog
        open={isPicking}
        onClose={() => setPicking(false)}
        propertyName={property.key}
        rowPageId={property.pageId}
        chosenIds={ids}
        onChange={change}
      />
    </div>
  );
}
