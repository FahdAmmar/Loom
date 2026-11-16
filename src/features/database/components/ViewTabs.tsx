import {
  CalendarDays,
  Columns3,
  Copy,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Table2,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  VIEW_TYPE_LABEL_KEYS,
  type DatabaseView,
  type DatabaseViewType,
} from "@/features/database/viewConfig";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/stores/useSettingsStore";

interface ViewTabsProps {
  views: DatabaseView[];
  activeViewId: string;
  /** Unique per block: ties each tab to the panel it controls. */
  idPrefix: string;
  onSelect: (viewId: string) => void;
  onAdd: (type: DatabaseViewType) => void;
  /** An empty name puts the view back under the name of its type. */
  onRename: (viewId: string, name: string) => void;
  onDuplicate: (viewId: string) => void;
  onDelete: (viewId: string) => void;
  /** The active view, shown inside the tab panel. */
  children: ReactNode;
}

const ICON_BUTTON_CLASS =
  "text-text-faint hover:text-foreground focus-visible:ring-ring flex size-7 shrink-0 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:outline-none";

interface RenameFormProps {
  initialName: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

function RenameForm({ initialName, onSubmit, onCancel }: RenameFormProps) {
  const t = useT();
  const [name, setName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement>(null);
  // Escape unmounts the input while it still has focus, which must not count as "leave and save".
  const isCancelled = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        isCancelled.current = true;
        onSubmit(name.trim());
      }}
    >
      <input
        ref={inputRef}
        aria-label={t("view.renameLabel")}
        value={name}
        dir="auto"
        maxLength={60}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => {
          if (isCancelled.current) return;
          isCancelled.current = true;
          onSubmit(name.trim());
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          isCancelled.current = true;
          onCancel();
        }}
        className="border-border focus-visible:border-ring w-36 rounded-md border bg-transparent px-2 py-1 text-sm outline-none"
      />
    </form>
  );
}

/**
 * The views of one database block as tabs, with the active view's content as the tab panel. The
 * plus button adds a view of the type picked from its menu; another menu renames, duplicates and deletes the active view. The last view cannot be
 * deleted, so a database always has something to show.
 */
export function ViewTabs({
  views,
  activeViewId,
  idPrefix,
  onSelect,
  onAdd,
  onRename,
  onDuplicate,
  onDelete,
  children,
}: ViewTabsProps) {
  const t = useT();
  const isRtl = useSettingsStore((s) => s.direction) === "rtl";
  const tablistRef = useRef<HTMLDivElement>(null);
  const [isRenaming, setRenaming] = useState(false);
  const [isConfirmingDelete, setConfirmingDelete] = useState(false);
  // The menu hands focus back to its button when it closes; renaming wants it in the input instead.
  const keepFocusOnClose = useRef(false);

  const active = views.find((view) => view.id === activeViewId) ?? views[0];
  const labelOf = (view: DatabaseView) => view.name || t(VIEW_TYPE_LABEL_KEYS[view.type]);
  const tabId = (viewId: string) => `${idPrefix}-tab-${viewId}`;
  const panelId = `${idPrefix}-panel`;

  function focusActiveTab() {
    tablistRef.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus();
  }

  // Arrow keys move between the tabs (roving tabindex), so the handler sits on the tabs themselves.
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const tabs = [...(tablistRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
    const current = tabs.indexOf(event.currentTarget);
    if (current === -1) return;
    const forward = isRtl ? "ArrowLeft" : "ArrowRight";
    const backward = isRtl ? "ArrowRight" : "ArrowLeft";
    let next = -1;
    if (event.key === forward) next = (current + 1) % tabs.length;
    else if (event.key === backward) next = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next === -1) return;
    event.preventDefault();
    tabs[next].focus();
    onSelect(views[next].id);
  }

  return (
    <div>
      <div className="mb-2 flex items-center gap-1">
        {/* Padding keeps the focus ring of the first and last tab from being clipped by the scroll area. */}
        <div
          ref={tablistRef}
          role="tablist"
          aria-label={t("view.group")}
          className="flex min-w-0 items-center gap-0.5 overflow-x-auto p-0.5"
        >
          {views.map((view) => {
            const isActive = view.id === active.id;
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                id={tabId(view.id)}
                aria-selected={isActive}
                aria-controls={panelId}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelect(view.id)}
                onKeyDown={handleTabKeyDown}
                className={cn(
                  "focus-visible:ring-ring max-w-48 shrink-0 truncate rounded-md px-2.5 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none",
                  isActive
                    ? "bg-accent text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {labelOf(view)}
              </button>
            );
          })}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("view.add")}
              title={t("view.add")}
              className={ICON_BUTTON_CLASS}
            >
              <Plus className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => onAdd("table")}>
              <Table2 className="size-3.5" />
              {t("view.table")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAdd("board")}>
              <Columns3 className="size-3.5" />
              {t("view.board")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAdd("calendar")}>
              <CalendarDays className="size-3.5" />
              {t("view.calendar")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAdd("gallery")}>
              <LayoutGrid className="size-3.5" />
              {t("view.gallery")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {isRenaming ? (
          <RenameForm
            initialName={active.name}
            onSubmit={(name) => {
              setRenaming(false);
              onRename(active.id, name);
              focusActiveTab();
            }}
            onCancel={() => {
              setRenaming(false);
              focusActiveTab();
            }}
          />
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t("view.options", { name: labelOf(active) })}
                className={ICON_BUTTON_CLASS}
              >
                <MoreHorizontal className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              onCloseAutoFocus={(event) => {
                if (!keepFocusOnClose.current) return;
                keepFocusOnClose.current = false;
                event.preventDefault();
              }}
            >
              <DropdownMenuItem
                onSelect={() => {
                  keepFocusOnClose.current = true;
                  setRenaming(true);
                }}
              >
                <Pencil className="size-3.5" />
                {t("view.rename")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onDuplicate(active.id)}>
                <Copy className="size-3.5" />
                {t("view.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={views.length === 1}
                onSelect={() => setConfirmingDelete(true)}
              >
                <Trash2 className="size-3.5" />
                {t("view.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(active.id)}>
        {children}
      </div>
      <ConfirmDialog
        open={isConfirmingDelete}
        title={t("view.deleteTitle", { name: labelOf(active) })}
        description={t("view.deleteDescription")}
        confirmLabel={t("view.deleteConfirm")}
        variant="destructive"
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={() => {
          setConfirmingDelete(false);
          onDelete(active.id);
        }}
      />
    </div>
  );
}
