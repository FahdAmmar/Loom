import { useRef } from "react";
import {
  ChevronsLeft,
  CheckSquare,
  ChevronsRight,
  FileStack,
  Network,
  Settings,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { NavLink } from "react-router";

import { Button } from "@/components/ui/button";
import { DailyNotesList } from "@/features/workspace/components/DailyNotesList";
import { FavoritesList } from "@/features/workspace/components/FavoritesList";
import { PageTree } from "@/features/workspace/components/PageTree";
import { RecentsList } from "@/features/workspace/components/RecentsList";
import { useDialogElement } from "@/hooks/useDialogElement";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import { useSidebarStore } from "@/stores/useSidebarStore";
import { WORKSPACE_ID } from "@/lib/workspace";

const NAV_ITEMS: { to: string; labelKey: MessageKey; icon: typeof Network }[] = [
  { to: `/w/${WORKSPACE_ID}/graph`, labelKey: "nav.graph", icon: Network },
  { to: `/w/${WORKSPACE_ID}/tasks`, labelKey: "nav.tasks", icon: CheckSquare },
  { to: `/w/${WORKSPACE_ID}/tags`, labelKey: "nav.tags", icon: Tag },
  { to: `/w/${WORKSPACE_ID}/templates`, labelKey: "nav.templates", icon: FileStack },
  { to: `/w/${WORKSPACE_ID}/trash`, labelKey: "nav.trash", icon: Trash2 },
];

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const t = useT();
  return (
    <nav aria-label={t("nav.navigation")} className="flex flex-col gap-1 px-2">
      {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
        <NavLink
          viewTransition
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "text-muted-foreground hover:bg-accent hover:text-accent-foreground flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors",
              isActive && "bg-secondary text-secondary-foreground font-medium",
            )
          }
        >
          <Icon className="size-4 shrink-0" />
          {t(labelKey)}
        </NavLink>
      ))}
    </nav>
  );
}

function SettingsLink({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const t = useT();
  return (
    <NavLink
      viewTransition
      to="/settings"
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "text-muted-foreground hover:bg-accent hover:text-accent-foreground flex items-center gap-3 rounded-md px-3 py-2 text-sm",
          isActive && "bg-secondary text-secondary-foreground font-medium",
        )
      }
    >
      <Settings className="size-4 shrink-0" />
      {!collapsed && t("nav.settings")}
    </NavLink>
  );
}

/** Shared body for the desktop rail and the mobile drawer. */
function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-3">
        <FavoritesList onNavigate={onNavigate} />
        <RecentsList onNavigate={onNavigate} />
        <DailyNotesList onNavigate={onNavigate} />
        <PageTree onNavigate={onNavigate} />
      </div>
      {/* Pinned so Tags, Templates and Trash are always reachable; on a very short
          window it caps at 45% and scrolls itself, so the page tree keeps its room. */}
      <div className="border-border max-h-[45%] shrink-0 overflow-y-auto border-t py-2">
        <NavList onNavigate={onNavigate} />
      </div>
    </div>
  );
}

export function Sidebar() {
  const t = useT();
  const isCollapsed = useSidebarStore((s) => s.isCollapsed);
  const toggleCollapsed = useSidebarStore((s) => s.toggleCollapsed);
  const isMobileOpen = useSidebarStore((s) => s.isMobileOpen);
  const closeMobile = useSidebarStore((s) => s.closeMobile);

  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogElement(dialogRef, isMobileOpen);

  return (
    <>
      {/* Desktop rail */}
      <aside
        className={cn(
          "border-border bg-background hidden shrink-0 flex-col border-e md:flex print:hidden",
          isCollapsed ? "w-16" : "w-64",
        )}
      >
        {isCollapsed ? (
          <div className="py-3">
            <NavList />
          </div>
        ) : (
          <SidebarBody />
        )}
        <div className="border-border border-t px-2 py-2">
          <SettingsLink collapsed={isCollapsed} />
          <button
            type="button"
            onClick={toggleCollapsed}
            className="text-muted-foreground hover:bg-accent hover:text-accent-foreground mt-1 flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm"
            aria-label={isCollapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
          >
            {isCollapsed ? (
              <ChevronsRight className="size-4 shrink-0 rtl:-scale-x-100" />
            ) : (
              <>
                <ChevronsLeft className="size-4 shrink-0 rtl:-scale-x-100" />
                {t("nav.collapse")}
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile drawer — a real <dialog>, not a div wearing role="dialog".
          Dismiss paths are explicit and keyboard-reachable: the close
          button, a nav/page tap, or native ESC handling. */}
      <dialog
        ref={dialogRef}
        aria-label={t("nav.navigation")}
        onClose={closeMobile}
        className={cn(
          "drawer-animated border-border bg-background m-0 h-dvh max-h-dvh w-64 max-w-none border-0 border-e p-0",
          "backdrop:bg-black/40",
          "fixed inset-y-0 start-0 md:hidden",
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-3 pt-3 pb-1">
            <span className="text-muted-foreground text-sm font-medium">
              {t("nav.navigation")}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("nav.closeNavigation")}
              onClick={closeMobile}
            >
              <X className="size-4" />
            </Button>
          </div>
          <SidebarBody onNavigate={closeMobile} />
          <div className="border-border border-t px-2 py-2">
            <SettingsLink onNavigate={closeMobile} />
          </div>
        </div>
      </dialog>
    </>
  );
}
