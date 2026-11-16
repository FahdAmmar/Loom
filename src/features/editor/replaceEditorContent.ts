import { createDocument, type Editor } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";

/**
 * Puts new stored text into a live editor after the block was changed from outside. The editor
 * gets a fresh state instead of a content command: the block's own undo stack must not keep
 * steps from before the change, or ⌘Z in that block would undo typing underneath the
 * replacement, and the page-level history (which recorded the change as one step) never run.
 * Nothing is emitted, because the caller already has this text.
 */
export function replaceEditorContent(editor: Editor, html: string) {
  const doc = createDocument(html, editor.schema);
  editor.view.updateState(
    EditorState.create({ schema: editor.schema, doc, plugins: editor.state.plugins }),
  );
}
