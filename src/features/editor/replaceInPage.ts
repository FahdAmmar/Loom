import { Editor } from "@tiptap/core";

import { findRangesToDocRanges } from "@/features/editor/findTextOffsets";
import { createTextExtensions } from "@/features/editor/textExtensions";
import type { TextRange } from "@/lib/findInPage";
import type { Block } from "@/types/entities";

/** The replace field is one line, but pasted text can carry line breaks that a block cannot hold. */
export function normalizeReplacement(text: string): string {
  return text.replace(/[\r\n]+/g, " ");
}

/**
 * Replaces ranges of a code block's source. Code is plain text, so slicing the string is safe;
 * rich text never is (see `HtmlReplacer`). Works from the end so earlier ranges stay valid.
 */
export function replaceInCode(code: string, ranges: TextRange[], replacement: string): string {
  let result = code;
  for (const { start, end } of [...ranges].sort((a, b) => b.start - a.start)) {
    result = result.slice(0, start) + replacement + result.slice(end);
  }
  return result;
}

/**
 * Replaces text inside stored rich text by editing a real document, never by string-replacing in
 * the HTML (which would hit tag names, attributes and entities). The editor is headless and is
 * reused for every block of one replace-all.
 */
export class HtmlReplacer {
  private readonly editor = new Editor({ extensions: createTextExtensions() });

  replace(html: string, ranges: TextRange[], replacement: string): string {
    this.editor.commands.setContent(html, { emitUpdate: false });
    const docRanges = findRangesToDocRanges(this.editor.state.doc, ranges);
    const { schema } = this.editor.state;
    const tr = this.editor.state.tr;

    // From the end, so each position is still right after the replacements behind it.
    for (let index = docRanges.length - 1; index >= 0; index -= 1) {
      const range = docRanges[index];
      if (!range) continue;
      if (replacement === "") {
        tr.delete(range.from, range.to);
        continue;
      }
      // The new text keeps the formatting of the text it replaces (bold stays bold).
      const marks = tr.doc.resolve(range.from).nodeAfter?.marks ?? [];
      tr.replaceWith(range.from, range.to, schema.text(replacement, marks));
    }
    this.editor.view.dispatch(tr);
    return this.editor.getHTML();
  }

  destroy() {
    this.editor.destroy();
  }
}

/**
 * New content for a block with the given ranges replaced, or null for a block find-in-page does
 * not edit. Every other key of the content (language, checked, due date) is kept.
 */
export function replaceInBlock(
  block: Block,
  ranges: TextRange[],
  replacement: string,
  replacer: HtmlReplacer,
): Block["content"] | null {
  const { content } = block;
  if (typeof content.html === "string") {
    return { ...content, html: replacer.replace(content.html, ranges, replacement) };
  }
  if (block.type === "code" && typeof content.code === "string") {
    return { ...content, code: replaceInCode(content.code, ranges, replacement) };
  }
  return null;
}
