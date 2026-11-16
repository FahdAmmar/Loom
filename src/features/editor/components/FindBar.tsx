import { CaseSensitive, ChevronDown, ChevronUp, WholeWord, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { replaceActiveMatch, replaceAllMatches } from "@/features/editor/findActions";
import { useEditorFocus } from "@/features/editor/useEditorFocus";
import { useToast } from "@/hooks/useToast";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/useEditorStore";
import { activeMatch, useFindStore } from "@/stores/useFindStore";

const FIELD_CLASS =
  "border-border bg-background text-foreground focus-visible:ring-ring h-8 min-w-0 flex-1 rounded-md border px-2 text-sm focus-visible:ring-2 focus-visible:outline-none";

interface BarButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
}

/** Icon button with a name for screen readers and a tooltip; `pressed` makes it a toggle. */
function BarButton({ label, onClick, children, pressed }: BarButtonProps) {
  const isToggle = pressed !== undefined;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label}
      aria-pressed={isToggle ? pressed : undefined}
      onClick={onClick}
      // A border, not only a tint, marks a toggle that is on.
      className={cn("size-8", pressed && "border-foreground/60 bg-accent border")}
    >
      {children}
    </Button>
  );
}

function FindBarPanel() {
  const t = useT();
  const { toast } = useToast();
  const { focus } = useEditorFocus();
  const query = useFindStore((s) => s.query);
  const options = useFindStore((s) => s.options);
  const matches = useFindStore((s) => s.matches);
  const activeIndex = useFindStore((s) => s.activeIndex);
  const focusTick = useFindStore((s) => s.focusTick);
  const findInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [replacement, setReplacement] = useState("");
  // "Replaced: 4" is true only for the blocks it was made on; any later change (typing, undo)
  // makes it stale, so it remembers which version of the blocks it belongs to.
  const blocksById = useEditorStore((s) => s.blocksById);
  const [replacedNotice, setReplacedNotice] = useState<{
    text: string;
    blocksById: typeof blocksById;
  } | null>(null);
  const notice = replacedNotice?.blocksById === blocksById ? replacedNotice.text : null;
  // Where the cursor was before the bar took focus, so Escape can give it back.
  const previousFocus = useRef<Element | null>(document.activeElement);

  useEffect(() => {
    findInputRef.current?.focus();
    findInputRef.current?.select();
  }, [focusTick]);

  // Escape closes the bar from any control in it. A listener on the document keeps this out of
  // the markup, where a keyboard handler on a landmark would not be an interactive element.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || !panelRef.current?.contains(document.activeElement)) return;
      event.preventDefault();
      event.stopPropagation();
      closeRef.current();
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);

  useEffect(() => setReplacedNotice(null), [query, options]);

  function close() {
    const blockId = activeMatch(useFindStore.getState())?.blockId;
    useFindStore.getState().close();
    const previous = previousFocus.current;
    if (previous instanceof HTMLElement && previous.isConnected && previous !== document.body) {
      previous.focus();
    } else {
      focus(blockId);
    }
  }

  function step(direction: "next" | "previous") {
    setReplacedNotice(null);
    useFindStore.getState()[direction]();
  }

  function runReplace(action: () => string | null) {
    try {
      const text = action();
      setReplacedNotice(
        text === null ? null : { text, blocksById: useEditorStore.getState().blocksById },
      );
    } catch {
      toast(t("find.replaceFailed"), "error");
    }
  }

  function replaceOne() {
    runReplace(() => {
      replaceActiveMatch(replacement);
      return null;
    });
  }

  function replaceAll() {
    runReplace(() => t("find.replaced", { count: replaceAllMatches(replacement) }));
  }

  function onFindKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    step(event.shiftKey ? "previous" : "next");
  }

  function onReplaceKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    replaceOne();
  }

  const hasMatches = matches.length > 0;
  let status = "";
  if (notice) status = notice;
  else if (query !== "") {
    status = hasMatches
      ? t("find.count", { current: activeIndex + 1, total: matches.length })
      : t("find.noResults");
  }

  return (
    <search
      ref={panelRef}
      aria-label={t("find.label")}
      className="border-border bg-popover text-popover-foreground sticky top-2 z-30 ms-auto mb-3 w-full max-w-md rounded-lg border p-2 shadow-md print:hidden"
    >
      <div className="flex flex-wrap items-center gap-1">
        <input
          ref={findInputRef}
          type="text"
          dir="auto"
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder={t("find.placeholder")}
          aria-label={t("find.placeholder")}
          onChange={(event) => useFindStore.getState().setQuery(event.target.value)}
          onKeyDown={onFindKeyDown}
          className={cn(FIELD_CLASS, "min-w-32")}
        />
        <output
          aria-live="polite"
          className="text-muted-foreground min-w-14 px-1 text-center text-xs tabular-nums"
        >
          {status}
        </output>
        <BarButton label={t("find.previous")} onClick={() => step("previous")}>
          <ChevronUp />
        </BarButton>
        <BarButton label={t("find.next")} onClick={() => step("next")}>
          <ChevronDown />
        </BarButton>
        <BarButton
          label={t("find.caseSensitive")}
          pressed={options.caseSensitive}
          onClick={() =>
            useFindStore.getState().setOptions({ caseSensitive: !options.caseSensitive })
          }
        >
          <CaseSensitive />
        </BarButton>
        <BarButton
          label={t("find.wholeWord")}
          pressed={options.wholeWord}
          onClick={() => useFindStore.getState().setOptions({ wholeWord: !options.wholeWord })}
        >
          <WholeWord />
        </BarButton>
        <BarButton label={t("find.close")} onClick={close}>
          <X />
        </BarButton>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <input
          type="text"
          dir="auto"
          autoComplete="off"
          spellCheck={false}
          value={replacement}
          placeholder={t("find.replacePlaceholder")}
          aria-label={t("find.replacePlaceholder")}
          onChange={(event) => setReplacement(event.target.value)}
          onKeyDown={onReplaceKeyDown}
          className={cn(FIELD_CLASS, "min-w-32")}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasMatches}
          onClick={replaceOne}
        >
          {t("find.replace")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasMatches}
          onClick={replaceAll}
        >
          {t("find.replaceAll")}
        </Button>
      </div>
    </search>
  );
}

/** Find and replace for the page on screen; rendered only while it is open. */
export function FindBar() {
  const isOpen = useFindStore((s) => s.isOpen);
  return isOpen ? <FindBarPanel /> : null;
}
