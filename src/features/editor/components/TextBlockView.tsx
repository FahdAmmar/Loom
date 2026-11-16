import { Megaphone } from "lucide-react";

import { LazyBlockText } from "@/features/editor/components/LazyBlockText";
import { TEXT_VARIANT_CLASSNAMES } from "@/features/editor/textBlockStyles";
import type { BlockEditingHandlers } from "@/features/editor/types";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import type { Block, BlockType } from "@/types/entities";

const PLACEHOLDERS: Partial<Record<BlockType, MessageKey>> = {
  paragraph: "editor.slashHint",
  heading1: "blockType.heading1",
  heading2: "blockType.heading2",
  heading3: "blockType.heading3",
  quote: "blockType.quote",
  callout: "editor.calloutPlaceholder",
};

interface TextBlockViewProps extends BlockEditingHandlers {
  block: Block & { content: { html?: string } };
}

export function TextBlockView({ block, ...handlers }: TextBlockViewProps) {
  const t = useT();
  const placeholderKey = PLACEHOLDERS[block.type];
  const editorEl = (
    <LazyBlockText
      blockId={block.id}
      html={typeof block.content.html === "string" ? block.content.html : ""}
      placeholder={placeholderKey && t(placeholderKey)}
      className={TEXT_VARIANT_CLASSNAMES[block.type]}
      blockType={block.type}
      {...handlers}
    />
  );

  if (block.type === "quote") {
    return <div className="border-border border-s-2 py-0.5 ps-3">{editorEl}</div>;
  }

  if (block.type === "callout") {
    return (
      <div className="bg-muted flex items-start gap-2.5 rounded-md px-3 py-2.5">
        <Megaphone className="text-brand-gold mt-0.5 size-4 shrink-0" />
        {editorEl}
      </div>
    );
  }

  return editorEl;
}
