import type { Editor } from "@tiptap/core";
import { Selection, TextSelection } from "@tiptap/pm/state";

/** Where the caret goes when an editor is focused: an end, or where the user clicked. */
export type InitialFocus = "start" | "end" | { x: number; y: number };

/**
 * Puts the caret in `editor` and focuses it, all inside the current event.
 *
 * Tiptap's own `focus` command moves the caret too, but it focuses the view on the next animation
 * frame. That late focus takes the focus back from wherever the reader went in the meantime (a
 * second Tab press right after the first), and it falls outside the tap or key press, which iOS
 * requires before it opens the keyboard.
 */
export function focusEditorAt(editor: Editor, where: InitialFocus): void {
  const { view } = editor;
  const { doc } = view.state;
  // A click beside the text has no position in it; the end is the natural place for that caret.
  const clicked =
    typeof where === "object" ? view.posAtCoords({ left: where.x, top: where.y }) : null;
  const selection =
    where === "start"
      ? Selection.atStart(doc)
      : clicked
        ? TextSelection.near(doc.resolve(clicked.pos))
        : Selection.atEnd(doc);
  view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
  view.focus();
}
