import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  BlockTextEditor,
  type BlockTextEditorProps,
} from "@/features/editor/components/BlockTextEditor";
import type { InitialFocus } from "@/features/editor/focusEditorAt";
import { StaticBlockText } from "@/features/editor/components/StaticBlockText";
import { useEditorFocus } from "@/features/editor/useEditorFocus";
import { useNearViewport } from "@/features/editor/useNearViewport";
import { useT } from "@/i18n/useT";
import { activeMatch, matchesInBlock, useFindStore } from "@/stores/useFindStore";

/**
 * The text of one block. It is drawn as static markup until someone needs to edit it, and only
 * then becomes a Tiptap editor, because an editor per block is the largest cost of a long page.
 * Once mounted the editor stays (its undo history and caret belong to it) until the page closes.
 *
 * An editor is also mounted, without taking focus, for a block that holds a find-in-page match and
 * is on or near the screen: the matches are drawn by an editor extension.
 */
export function LazyBlockText(props: BlockTextEditorProps) {
  const { blockId, html, placeholder, className, blockType } = props;
  const t = useT();
  const { register } = useEditorFocus();
  const staticRef = useRef<HTMLDivElement>(null);
  // `null` until an editor was asked for; then where its caret goes (none: leave focus alone).
  const [request, setRequest] = useState<{ focus?: InitialFocus } | null>(null);

  const hasFindMatch = useFindStore((s) => matchesInBlock(s.matches, blockId).length > 0);
  const hasActiveFindMatch = useFindStore((s) => activeMatch(s)?.blockId === blockId);
  const isNearScreen = useNearViewport(staticRef, hasFindMatch && request === null);
  const isWantedByFind = hasFindMatch && (hasActiveFindMatch || isNearScreen);
  const showEditor = request !== null || isWantedByFind;

  useEffect(() => {
    if (isWantedByFind && request === null) setRequest({});
  }, [isWantedByFind, request]);

  // Enter, the arrow keys and "continue writing" focus blocks by id; this makes them work for a
  // block that has no editor yet. A mounted editor registers itself instead.
  useEffect(() => {
    if (showEditor) return;
    return register(blockId, () => setRequest({ focus: "end" }));
  }, [showEditor, blockId, register]);

  if (showEditor) {
    return <BlockTextEditor {...props} initialFocus={request?.focus} />;
  }

  return (
    <StaticBlockText
      ref={staticRef}
      html={html}
      placeholder={placeholder}
      emptyLabel={placeholder ?? t("editor.blockContent")}
      contentLabel={t("editor.blockContent")}
      className={className}
      blockType={blockType}
      // Synchronous, so the editor exists and has focus before the gesture ends: iOS opens the
      // keyboard only for focus that happens inside the tap.
      onActivate={(focus) => flushSync(() => setRequest({ focus }))}
    />
  );
}
