/** Copies text; false when the browser has no clipboard API (insecure page) or refuses. */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Copies a rich version and a plain one together, so a paste into the editor gets the markup
 * and a paste into a text field gets the text. Falls back to the text alone when the browser
 * cannot write HTML to the clipboard; false when even that fails.
 */
export async function copyRichText(html: string, text: string): Promise<boolean> {
  const canWriteRich =
    typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
  if (!canWriteRich) return copyText(text);
  try {
    const item = new ClipboardItem({
      "text/html": new Blob([html], { type: "text/html" }),
      "text/plain": new Blob([text], { type: "text/plain" }),
    });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return copyText(text);
  }
}
