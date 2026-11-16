import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/useT";

interface NoSubpagesProps {
  onAddPage: () => void;
}

/** What a database shows before its page has any sub-pages, whichever way its views draw them. */
export function NoSubpages({ onAddPage }: NoSubpagesProps) {
  const t = useT();
  return (
    <div className="border-border flex flex-col items-center gap-2 rounded-md border border-dashed px-6 py-8 text-center">
      <p className="text-muted-foreground text-sm">{t("table.noSubpages")}</p>
      <p className="text-text-faint text-xs">{t("table.noSubpagesHint")}</p>
      <Button size="sm" className="mt-1" onClick={onAddPage}>
        <Plus className="size-3.5" />
        {t("page.new")}
      </Button>
    </div>
  );
}
