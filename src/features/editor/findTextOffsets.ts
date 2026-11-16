import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

import { ATOM_CHAR, type TextRange } from "@/lib/findInPage";

/** A range in editor positions (what `Decoration.inline` and transactions use). */
export interface DocRange {
  from: number;
  to: number;
}

interface FindTextMap {
  text: string;
  /** Editor position just before each character of `text`. */
  starts: number[];
  /** Editor position just after each character of `text`. */
  ends: number[];
}

/**
 * Lays a block's document out the way `htmlToFindText` (src/lib/findInPage.ts) does: one
 * character per editor position, a line break as "\n", a wikilink chip as `ATOM_CHAR`, and
 * paragraphs joined by "\n". The two must stay in step; a test compares them on real editors.
 */
function buildFindTextMap(doc: ProseMirrorNode): FindTextMap {
  const parts: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  let previousContentEnd = 0;

  doc.forEach((block, blockOffset, blockIndex) => {
    const contentStart = blockOffset + 1;
    if (blockIndex > 0) {
      // The "\n" between two paragraphs has no position of its own: it is the gap between them.
      parts.push("\n");
      starts.push(previousContentEnd);
      ends.push(contentStart);
    }
    block.forEach((child, childOffset) => {
      const position = contentStart + childOffset;
      if (child.isText) {
        const value = child.text ?? "";
        parts.push(value);
        for (let index = 0; index < value.length; index += 1) {
          starts.push(position + index);
          ends.push(position + index + 1);
        }
        return;
      }
      parts.push(child.type.name === "hardBreak" ? "\n" : ATOM_CHAR);
      starts.push(position);
      ends.push(position + child.nodeSize);
    });
    previousContentEnd = blockOffset + block.nodeSize - 1;
  });

  return { text: parts.join(""), starts, ends };
}

export function docFindText(doc: ProseMirrorNode): string {
  return buildFindTextMap(doc).text;
}

/**
 * Editor positions for ranges measured in find text, in the same order as `ranges`. A range that
 * no longer fits the document (the text changed since the match was found) gives `null`.
 */
export function findRangesToDocRanges(
  doc: ProseMirrorNode,
  ranges: TextRange[],
): (DocRange | null)[] {
  const map = buildFindTextMap(doc);
  return ranges.map(({ start, end }) => {
    if (start < 0 || end <= start || end > map.text.length) return null;
    return { from: map.starts[start], to: map.ends[end - 1] };
  });
}
