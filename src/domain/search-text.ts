// The signs written as an apostrophe.
const APOSTROPHE = "'’ʼ‘`´";
const DROPPED = new RegExp(`\\p{M}|[${APOSTROPHE}]`, "gu");

// й and ї are letters of their own; every other mark is an accent. Apostrophes are dropped,
// whichever was typed, so пам'ять, памʼять and память are one word.
export const foldForSearch = (text: string) =>
  text
    .normalize("NFD")
    .toLowerCase()
    .replace(/и\u0306/g, "й")
    .replace(/і\u0308/g, "ї")
    .replace(DROPPED, "");

// The words of a folded text.
export const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

export type Mark = { text: string; found: boolean };

// A word as written, with its accents and apostrophes.
const WRITTEN = new RegExp(
  `[\\p{L}\\p{M}\\p{N}]+(?:[${APOSTROPHE}][\\p{L}\\p{M}\\p{N}]+)*`,
  "gu",
);

// The text in pieces, the words whose folded form is one of found marked.
export function marks(text: string, found: readonly string[]): Mark[] {
  const terms = new Set(found);
  const pieces: Mark[] = [];
  const add = (piece: string, hit: boolean) => {
    const last = pieces.at(-1);
    if (last?.found === hit) last.text += piece;
    else if (piece) pieces.push({ text: piece, found: hit });
  };
  let end = 0;
  for (const word of text.matchAll(WRITTEN)) {
    add(text.slice(end, word.index), false);
    add(word[0], terms.has(foldForSearch(word[0])));
    end = word.index + word[0].length;
  }
  add(text.slice(end), false);
  return pieces;
}

// Whether two words differ by one letter added, dropped or changed at most.
export function oneTypo(a: string, b: string) {
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (
    end < a.length - start &&
    end < b.length - start &&
    a.at(-1 - end) === b.at(-1 - end)
  ) {
    end++;
  }
  return a.length - start - end <= 1 && b.length - start - end <= 1;
}
