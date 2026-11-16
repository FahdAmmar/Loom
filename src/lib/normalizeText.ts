/**
 * Text normalisation shared by everything that matches text "loosely":
 * search, wikilink suggestions, the graph filter.
 *
 * Both sides of a comparison go through the same folding, so `مَدرَسة`,
 * `مدرسة` and `مدرسه` are one word and `Café` equals `cafe`. The folding is
 * applied per character, which keeps the offsets trackable: `normalizeWithMap`
 * returns, for every output character, where it came from in the original.
 *
 * Folding rules:
 * - lower-casing (unless `caseSensitive` is set, for "match case" in find-in-page);
 * - Arabic diacritics (harakat), superscript alef, tatweel and Quranic
 *   annotation marks are dropped;
 * - alef forms `أ إ آ ٱ` become `ا`, `ى` becomes `ي`, `ة` becomes `ه`
 *   (the last one is lossy — `مدرسة` and `مدرسه` become the same word —
 *   which is the point for search and the reason this is not used for storage);
 * - Arabic-Indic (`٠-٩`) and Persian (`۰-۹`) digits become `0-9`;
 * - accents on letters are dropped (`é` → `e`).
 *
 * Deliberately not folded in v1: hamza on waw/yeh (`ؤ`, `ئ`) and Persian
 * letter variants (`ک`, `ی`). Both are one more entry in `ARABIC_FOLD`.
 */

export interface NormalizedText {
  /** The folded text. */
  text: string;
  /** `map[i]` is the index in the original string of the character that produced
   * `text[i]`. When one original character expands to several, they all point at it. */
  map: number[];
}

const ARABIC_FOLD: Readonly<Record<number, string>> = {
  0x0622: "ا", // آ → ا
  0x0623: "ا", // أ → ا
  0x0625: "ا", // إ → ا
  0x0671: "ا", // ٱ → ا
  0x0649: "ي", // ى → ي
  0x0629: "ه", // ة → ه
};

const COMBINING_MARKS = /[̀-ͯ]/g;

function isAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 0x7f) return false;
  }
  return true;
}

/** Marks that only change how an Arabic letter is pronounced or drawn. */
function isArabicMark(code: number): boolean {
  return (
    (code >= 0x064b && code <= 0x065f) || // harakat, shadda, sukun, hamza marks
    code === 0x0670 || // superscript alef
    code === 0x0640 || // tatweel
    (code >= 0x06d6 && code <= 0x06ed) // Quranic annotation marks
  );
}

function foldArabic(ch: string, code: number): string {
  if (isArabicMark(code)) return "";
  const letter = ARABIC_FOLD[code];
  if (letter !== undefined) return letter;
  if (code >= 0x0660 && code <= 0x0669) return String.fromCharCode(code - 0x0660 + 0x30);
  if (code >= 0x06f0 && code <= 0x06f9) return String.fromCharCode(code - 0x06f0 + 0x30);
  // NFD is not applied here: it would split `ؤ` and `ئ` into letter + hamza mark.
  return ch;
}

/** Drops accents from one letter. Only a single letter plus accents is
 * accepted as the result: Hangul and kana also decompose, into *other* letters
 * (か + ゙), and searching for `か` must not find `が`. */
function stripAccents(ch: string): string {
  if (ch.charCodeAt(0) < 0xc0) return ch;
  const bare = ch.normalize("NFD").replace(COMBINING_MARKS, "");
  if (bare.length === 1) return bare;
  return bare.length === 0 ? "" : ch; // length 0: a standalone combining mark
}

function foldOther(ch: string, caseSensitive: boolean): string {
  if (caseSensitive) return stripAccents(ch);
  let folded = "";
  // `İ` lower-cases to two characters (i + combining dot), so fold the result per character.
  for (const lower of ch.toLowerCase()) folded += stripAccents(lower);
  return folded;
}

function foldChar(ch: string, code: number, caseSensitive: boolean): string {
  if (code >= 0x0600 && code <= 0x06ff) return foldArabic(ch, code);
  return foldOther(ch, caseSensitive);
}

function fold(text: string, map: number[] | null, caseSensitive: boolean): string {
  if (isAscii(text)) {
    if (map) for (let i = 0; i < text.length; i++) map.push(i);
    return caseSensitive ? text : text.toLowerCase();
  }

  let folded = "";
  let index = 0;
  for (const ch of text) {
    const out = foldChar(ch, ch.charCodeAt(0), caseSensitive);
    if (map) {
      for (let k = 0; k < out.length; k++) map.push(index + Math.min(k, ch.length - 1));
    }
    folded += out;
    index += ch.length;
  }
  return folded;
}

export interface NormalizeOptions {
  /** Keep upper and lower case apart. Everything else (accents, Arabic forms, digits) is still folded. */
  caseSensitive?: boolean;
}

/** The folded text together with the original index of every folded character. */
export function normalizeWithMap(text: string, options: NormalizeOptions = {}): NormalizedText {
  const map: number[] = [];
  return { text: fold(text, map, options.caseSensitive === true), map };
}

/** Just the folded text. Cheaper than `normalizeWithMap`: no map is built. */
export function normalizeForSearch(text: string, options: NormalizeOptions = {}): string {
  return fold(text, null, options.caseSensitive === true);
}

/**
 * Converts a `[start, end)` range in the folded text back to the original
 * text. `end` becomes the original index of the *next* folded character, so
 * diacritics that follow the last matched letter stay inside the range.
 */
export function toOriginalRange(
  map: readonly number[],
  originalLength: number,
  start: number,
  end: number,
): [number, number] {
  const originalStart = start < map.length ? map[start] : originalLength;
  // A match can end in the middle of one original character that expanded into
  // several; step over the rest of it so the range never cuts a character in half.
  let next = end;
  while (next > 0 && next < map.length && map[next] === map[next - 1]) next++;
  const originalEnd = next < map.length ? map[next] : originalLength;
  return [originalStart, originalEnd];
}
