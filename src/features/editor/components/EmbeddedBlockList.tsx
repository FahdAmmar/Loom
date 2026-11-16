import { ChevronDown, Megaphone } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";

import { headingLevelOf } from "@/features/editor/blockTextAttributes";
import { TEXT_VARIANT_CLASSNAMES } from "@/features/editor/textBlockStyles";
import { useT } from "@/i18n/useT";
import { groupIntoRuns } from "@/lib/blocks";
import { markMissingLinkTargets, type MissingLinkHints } from "@/lib/blockLink";
import { getEmbeddedNesting } from "@/lib/embeds";
import { renderMath } from "@/lib/renderMath";
import { toStaticBlockHtml } from "@/lib/staticBlockHtml";
import { findMergeAt, isCoveredCell, readTableContent } from "@/lib/table";
import { cn } from "@/lib/utils";
import type { Block } from "@/types/entities";

const NESTING_STEP_REM = 1.5;

interface TextProps {
  html: string;
  className?: string;
  headingLevel?: number;
  missingBlockIds: ReadonlySet<string>;
  hints: MissingLinkHints;
}

/** Stored text goes through the same sanitizer and chip marking as every static block. */
function EmbeddedText({ html, className, headingLevel, missingBlockIds, hints }: TextProps) {
  const markup = useMemo(
    () => ({ __html: markMissingLinkTargets(toStaticBlockHtml(html), missingBlockIds, hints) }),
    [html, missingBlockIds, hints],
  );
  const heading = headingLevel ? { role: "heading", "aria-level": headingLevel } : {};
  return (
    <div className="prose-block min-w-0">
      <div
        dir="auto"
        // Same role as the live editor gives a heading block.
        {...heading}
        className={cn("block-text-static", className)}
        dangerouslySetInnerHTML={markup}
      />
    </div>
  );
}

function EmbeddedMath({ latex }: { latex: string }) {
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void renderMath(latex).then((result) => {
      if (isCurrent) setHtml(result.ok && result.html !== "" ? result.html : null);
    });
    return () => {
      isCurrent = false;
    };
  }, [latex]);

  // `renderMath` returns markup that KaTeX produced and DOMPurify cleaned.
  return html ? (
    <div className="overflow-x-auto py-1" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <pre className="bg-muted overflow-x-auto rounded-md px-3 py-2 font-mono text-sm" dir="ltr">
      <code>{latex}</code>
    </pre>
  );
}

function EmbeddedTable({ content }: { content: Block["content"] }) {
  const table = readTableContent(content);
  // Cells have no ids of their own; their position is their identity, and it only changes with the content.
  const rows = table.rows.map((cells, row) => ({
    key: `row-${row}`,
    cells: cells.map((text, column) => ({ key: `cell-${column}`, row, column, text })),
  }));
  return (
    <div className="overflow-x-auto">
      <table className="border-border w-full border-collapse text-sm">
        <tbody>
          {rows.map(({ key, cells }) => (
            <tr key={key}>
              {cells.map((cell) => {
                if (isCoveredCell(table, cell.row, cell.column)) return null;
                const merge = findMergeAt(table, cell.row, cell.column);
                return (
                  <td
                    key={cell.key}
                    rowSpan={merge?.rowSpan}
                    colSpan={merge?.colSpan}
                    dir="auto"
                    className="border-border border px-2 py-1 align-top"
                  >
                    {cell.text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChecklistItem({ block, children }: { block: Block; children: ReactNode }) {
  const labelId = useId();
  return (
    <li className="flex items-start gap-2 py-0.5">
      <input
        type="checkbox"
        checked={block.content.checked === true}
        disabled
        aria-labelledby={labelId}
        className="mt-1.5 size-3.5 shrink-0 accent-[var(--brand-mint)]"
      />
      <div id={labelId} className="min-w-0">
        {children}
      </div>
    </li>
  );
}

interface EmbeddedBlockListProps {
  blocks: readonly Block[];
  /** Every block of the embedded page, to tell how deep inside toggles each one sits. */
  blocksById: Record<string, Block>;
  /** Linked blocks that are gone, so their chips look spent like everywhere else. */
  missingBlockIds: ReadonlySet<string>;
  /** Draws an embed found inside the embedded content; the caller knows the pages above it. */
  renderEmbed: (block: Block) => ReactNode;
}

/**
 * Blocks drawn for reading only: no editor, no drag handles. Deliberately without `data-block-id`:
 * those ids belong to the blocks of the page being edited, and the scroll, outline and flash code
 * look blocks up by them, so a copy here would be found first.
 */
export function EmbeddedBlockList({
  blocks,
  blocksById,
  missingBlockIds,
  renderEmbed,
}: EmbeddedBlockListProps) {
  const t = useT();
  const headingMissing = t("wikilink.headingMissing");
  const blockMissing = t("wikilink.blockMissing");
  const hints = useMemo(
    () => ({ heading: headingMissing, block: blockMissing }),
    [headingMissing, blockMissing],
  );
  const nesting = useMemo(() => getEmbeddedNesting(blocks, blocksById), [blocks, blocksById]);
  const runs = useMemo(() => groupIntoRuns([...blocks]), [blocks]);

  function text(block: Block, className?: string) {
    return (
      <EmbeddedText
        html={typeof block.content.html === "string" ? block.content.html : ""}
        className={className ?? TEXT_VARIANT_CLASSNAMES[block.type]}
        headingLevel={headingLevelOf(block.type)}
        missingBlockIds={missingBlockIds}
        hints={hints}
      />
    );
  }

  function single(block: Block): ReactNode {
    switch (block.type) {
      case "paragraph":
      case "heading1":
      case "heading2":
      case "heading3":
        return text(block);
      case "quote":
        return <div className="border-border border-s-2 py-0.5 ps-3">{text(block)}</div>;
      case "callout":
        return (
          <div className="bg-muted flex items-start gap-2.5 rounded-md px-3 py-2.5">
            <Megaphone className="text-brand-gold mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {text(block)}
          </div>
        );
      case "toggle":
        // Its children follow it in the list, so it is drawn open.
        return (
          <div className="flex items-start gap-1.5">
            <ChevronDown className="text-text-faint mt-1 size-4 shrink-0" aria-hidden="true" />
            {text(block)}
          </div>
        );
      case "code":
        return (
          <pre
            className="bg-muted overflow-x-auto rounded-md px-3 py-2 font-mono text-sm"
            dir="ltr"
          >
            <code>{typeof block.content.code === "string" ? block.content.code : ""}</code>
          </pre>
        );
      case "divider":
        return <hr className="border-border my-2" />;
      case "table":
        return <EmbeddedTable content={block.content} />;
      case "math":
        return (
          <EmbeddedMath
            latex={typeof block.content.latex === "string" ? block.content.latex : ""}
          />
        );
      case "pageEmbed":
        return renderEmbed(block);
      default:
        // Images, files, videos, boards, databases and the table of contents are not drawn here.
        return (
          <p className="text-text-faint text-sm">
            {t("pageEmbed.notShown", { type: t(`blockType.${block.type}`) })}
          </p>
        );
    }
  }

  return (
    <div className="flex flex-col gap-0.5">
      {runs.map((run) => {
        if (run.kind === "single") {
          return (
            <div
              key={run.block.id}
              style={{
                marginInlineStart: `${(nesting.get(run.block.id) ?? 0) * NESTING_STEP_REM}rem`,
              }}
            >
              {single(run.block)}
            </div>
          );
        }
        const first = run.blocks[0];
        const style = {
          marginInlineStart: `${(nesting.get(first.id) ?? 0) * NESTING_STEP_REM}rem`,
        };
        if (run.type === "checklist") {
          return (
            <ul key={first.id} style={style} className="flex flex-col gap-0.5">
              {run.blocks.map((block) => (
                <ChecklistItem key={block.id} block={block}>
                  {text(block, "")}
                </ChecklistItem>
              ))}
            </ul>
          );
        }
        const ListTag = run.type === "numberedList" ? "ol" : "ul";
        return (
          <ListTag
            key={first.id}
            style={style}
            className={cn("ps-6", run.type === "numberedList" ? "list-decimal" : "list-disc")}
          >
            {run.blocks.map((block) => (
              <li key={block.id} className="marker:text-text-faint py-0.5">
                {text(block, "")}
              </li>
            ))}
          </ListTag>
        );
      })}
    </div>
  );
}
