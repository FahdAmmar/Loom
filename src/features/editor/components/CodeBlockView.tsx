import { Copy, ListOrdered, WrapText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useToast } from "@/hooks/useToast";
import { useT } from "@/i18n/useT";
import { copyText } from "@/lib/clipboard";
import { splitAtRanges } from "@/lib/findInPage";
import { CODE_LANGUAGE_OPTIONS, highlightCode, resolveCodeLanguage } from "@/lib/highlightCode";
import { cn } from "@/lib/utils";
import { activeMatch, matchesInBlock, useFindStore } from "@/stores/useFindStore";

/** What a code block stores. `wrap` is on unless it is `false`, so older blocks look as before. */
export interface CodeBlockContent {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  wrap?: boolean;
}

interface CodeBlockViewProps {
  /** Lets the block show its find-in-page matches. */
  blockId: string;
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  wrap?: boolean;
  onChange: (content: CodeBlockContent) => void;
  onBackspaceEmpty: () => void;
}

// The textarea, the highlighted layer and the line-number gutter must share every text metric to
// stay aligned: same font, size, line height and vertical padding.
const TEXT_METRICS = "px-3 py-2 font-mono text-sm leading-normal";
const TEXT_LAYER = `col-start-1 row-start-1 ${TEXT_METRICS}`;
const WRAPPED = "whitespace-pre-wrap break-words";
// Wrapped lines would break "one number per line", so numbered code scrolls sideways instead.
const UNWRAPPED = "whitespace-pre";

const TOGGLE_BUTTON =
  "text-text-faint hover:bg-secondary hover:text-foreground focus-visible:ring-ring flex size-7 items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";

export function CodeBlockView({
  blockId,
  code,
  language,
  showLineNumbers = false,
  wrap = true,
  onChange,
  onBackspaceEmpty,
}: CodeBlockViewProps) {
  const t = useT();
  const { toast } = useToast();
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const selected = resolveCodeLanguage(language);
  const isWrapped = wrap && !showLineNumbers;
  const lineCount = useMemo(() => code.split("\n").length, [code]);
  const lineNumbers = useMemo(
    () => Array.from({ length: lineCount }, (_, index) => index + 1).join("\n"),
    [lineCount],
  );
  const findMatches = useFindStore((s) => matchesInBlock(s.matches, blockId));
  const activeFindStart = useFindStore((s) => {
    const active = activeMatch(s);
    return active?.blockId === blockId ? active.start : null;
  });
  // A clipped layer would not widen its column, so unwrapped code could never scroll sideways.
  const textLayer = `${TEXT_LAYER} m-0 ${isWrapped ? `overflow-hidden ${WRAPPED}` : UNWRAPPED}`;

  useEffect(() => {
    let cancelled = false;
    highlightCode(code, language)
      .then((html) => !cancelled && setHighlighted(html))
      .catch(() => !cancelled && setHighlighted(null));
    return () => {
      cancelled = true;
    };
  }, [code, language]);

  // The view always sends the whole content: the store replaces it rather than merging.
  function update(patch: Partial<CodeBlockContent>) {
    onChange({ code, language, showLineNumbers, wrap, ...patch });
  }

  async function handleCopy() {
    const copied = await copyText(code);
    toast(copied ? t("code.copied") : t("code.copyFailed"), copied ? "success" : "error");
  }

  return (
    <div className="border-border bg-muted rounded-md border">
      <div className="border-border flex items-center gap-1 border-b px-2 py-1">
        <select
          aria-label={t("code.language")}
          value={selected ?? ""}
          onChange={(e) => update({ language: e.target.value || undefined })}
          className="text-text-faint hover:text-foreground cursor-pointer rounded bg-transparent px-1 font-mono text-xs"
        >
          <option value="">{t("code.plainText")}</option>
          {CODE_LANGUAGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <div className="ms-auto flex items-center gap-0.5 print:hidden">
          <button
            type="button"
            aria-pressed={showLineNumbers}
            aria-label={t("code.lineNumbers")}
            title={t("code.lineNumbers")}
            onClick={() => update({ showLineNumbers: !showLineNumbers })}
            className={cn(TOGGLE_BUTTON, showLineNumbers && "bg-secondary text-foreground")}
          >
            <ListOrdered className="size-4" />
          </button>
          <button
            type="button"
            aria-pressed={isWrapped}
            aria-label={t("code.wrap")}
            title={showLineNumbers ? t("code.wrapOffWithNumbers") : t("code.wrap")}
            disabled={showLineNumbers}
            onClick={() => update({ wrap: !wrap })}
            className={cn(TOGGLE_BUTTON, isWrapped && "bg-secondary text-foreground")}
          >
            <WrapText className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t("code.copy")}
            title={t("code.copy")}
            disabled={code === ""}
            onClick={handleCopy}
            className={TOGGLE_BUTTON}
          >
            <Copy className="size-4" />
          </button>
        </div>
      </div>

      <div className="flex" dir="ltr">
        {showLineNumbers && (
          <div
            aria-hidden="true"
            data-testid="code-gutter"
            className={`${TEXT_METRICS} border-border text-text-faint border-e text-end whitespace-pre select-none`}
          >
            {lineNumbers}
          </div>
        )}
        <div
          className={cn(
            "grid min-w-0 flex-1",
            !isWrapped && "overflow-x-auto overflow-y-hidden",
          )}
        >
          {findMatches.length > 0 && (
            // Drawn first, so it sits behind the syntax colours and the textarea.
            <pre aria-hidden="true" className={`${textLayer} find-layer text-transparent`}>
              {splitAtRanges(code, findMatches, activeFindStart).map((segment) =>
                segment.isMatch ? (
                  <mark
                    key={segment.start}
                    className={segment.isActive ? "find-match find-match-active" : "find-match"}
                  >
                    {segment.text}
                  </mark>
                ) : (
                  <span key={segment.start}>{segment.text}</span>
                ),
              )}
            </pre>
          )}
          {/* Sets the height of the block (the textarea fills it) and, when lines do not wrap, the
              width to scroll across. Without syntax colours it is invisible. */}
          <pre
            aria-hidden="true"
            className={cn(textLayer, highlighted === null && "invisible")}
          >
            {highlighted !== null ? (
              <code dangerouslySetInnerHTML={{ __html: highlighted }} />
            ) : (
              code
            )}
            {/* A trailing newline would otherwise collapse and shift the last line. */}
            {code.endsWith("\n") ? "\n" : ""}
          </pre>
          <textarea
            value={code}
            rows={1}
            wrap={isWrapped ? "soft" : "off"}
            spellCheck={false}
            aria-label={t("code.label")}
            dir="ltr"
            placeholder={t("code.placeholder")}
            onChange={(e) => update({ code: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const el = e.currentTarget;
                const { selectionStart, selectionEnd } = el;
                const next = `${code.slice(0, selectionStart)}\t${code.slice(selectionEnd)}`;
                update({ code: next });
                requestAnimationFrame(() => {
                  el.selectionStart = el.selectionEnd = selectionStart + 1;
                });
              } else if (e.key === "Backspace" && code === "") {
                onBackspaceEmpty();
              }
            }}
            className={`${TEXT_LAYER} text-foreground h-full w-full resize-none overflow-hidden bg-transparent outline-none ${
              isWrapped ? WRAPPED : UNWRAPPED
            } ${highlighted !== null ? "caret-foreground relative text-transparent" : ""}`}
          />
        </div>
      </div>
    </div>
  );
}
