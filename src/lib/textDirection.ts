// Scripts that are written right to left. Everything else with letters is treated as left to right.
const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;
const ANY_LETTER = /\p{L}/u;

/**
 * Direction of a text by its first letter, like `dir="auto"` does. Returns `undefined`
 * when there is no letter yet (empty or only digits and symbols), so the caller can
 * keep the surrounding direction.
 */
export function detectTextDirection(text: string): "ltr" | "rtl" | undefined {
  for (const char of text) {
    if (!ANY_LETTER.test(char)) continue;
    return RTL_LETTER.test(char) ? "rtl" : "ltr";
  }
  return undefined;
}
