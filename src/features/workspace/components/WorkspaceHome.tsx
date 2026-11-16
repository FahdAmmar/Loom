import { CalendarDays, FilePlus, Network } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import * as dailyNotesApi from "@/api/dailyNotes";
import { Button } from "@/components/ui/button";
import { HomePageCard } from "@/features/workspace/components/HomePageCard";
import { HomeSection } from "@/features/workspace/components/HomeSection";
import { HomeTasks } from "@/features/workspace/components/HomeTasks";
import { useToast } from "@/hooks/useToast";
import { localeFromDirection } from "@/i18n";
import { useT } from "@/i18n/useT";
import { formatRelativeTime } from "@/lib/home";
import { usePageStore } from "@/stores/usePageStore";
import { useSettingsStore } from "@/stores/useSettingsStore";

const MAX_CARDS = 6;

interface WorkspaceHomeProps {
  workspaceId: string;
  onNewPage: () => void;
}

export function WorkspaceHome({ workspaceId, onNewPage }: WorkspaceHomeProps) {
  const t = useT();
  const navigate = useNavigate();
  const { toast } = useToast();
  const direction = useSettingsStore((s) => s.direction);
  const locale = localeFromDirection(direction);
  const pagesById = usePageStore((s) => s.pagesById);
  const recentPageIds = usePageStore((s) => s.recentPageIds);
  const addPage = usePageStore((s) => s.addPage);
  const [isOpeningToday, setOpeningToday] = useState(false);

  const now = new Date();
  const longDate = new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(now);

  const recents = recentPageIds
    .map((id) => pagesById[id])
    .filter((page) => page && !page.deletedAt)
    .slice(0, MAX_CARDS);
  const favorites = Object.values(pagesById)
    .filter((page) => page.isFavorite && !page.deletedAt)
    .sort((a, b) => a.title.localeCompare(b.title))
    .slice(0, MAX_CARDS);

  async function handleOpenToday() {
    setOpeningToday(true);
    try {
      // The API writes straight to the mock DB, so the page store is synced by hand.
      const page = await dailyNotesApi.getOrCreateTodayNote(workspaceId);
      addPage(page);
      navigate(`/w/${workspaceId}/p/${page.id}`, { viewTransition: true });
    } catch {
      toast(t("home.todayFailed"), "error");
      setOpeningToday(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-semibold">{t("home.title")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{longDate}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={onNewPage}>
            <FilePlus />
            {t("page.new")}
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link viewTransition to={`/w/${workspaceId}/graph`}>
              <Network />
              {t("home.openGraph")}
            </Link>
          </Button>
        </div>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-8">
          <HomeSection id="home-today" title={t("home.today")}>
            <button
              type="button"
              onClick={handleOpenToday}
              disabled={isOpeningToday}
              className="border-border bg-card hover:bg-accent flex items-center gap-3 rounded-xl border p-4 text-start transition-colors disabled:opacity-60"
            >
              <span
                aria-hidden="true"
                className="bg-brand-mint/15 text-brand-mint-ink flex size-10 shrink-0 items-center justify-center rounded-lg"
              >
                <CalendarDays className="size-5" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-foreground text-sm font-medium">
                  {t("home.openToday")}
                </span>
                <span className="text-text-faint text-xs">{longDate}</span>
              </span>
            </button>
          </HomeSection>
          <HomeTasks workspaceId={workspaceId} />
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          {recents.length > 0 && (
            <HomeSection id="home-recent" title={t("home.recent")}>
              <ul className="grid gap-2 sm:grid-cols-2">
                {recents.map((page) => (
                  <li key={page.id} className="min-w-0">
                    <HomePageCard
                      page={page}
                      workspaceId={workspaceId}
                      edited={formatRelativeTime(page.updatedAt, now, locale)}
                    />
                  </li>
                ))}
              </ul>
            </HomeSection>
          )}
          {favorites.length > 0 && (
            <HomeSection id="home-favorites" title={t("home.favorites")}>
              <ul className="grid gap-2 sm:grid-cols-2">
                {favorites.map((page) => (
                  <li key={page.id} className="min-w-0">
                    <HomePageCard page={page} workspaceId={workspaceId} />
                  </li>
                ))}
              </ul>
            </HomeSection>
          )}
        </div>
      </div>
    </div>
  );
}
