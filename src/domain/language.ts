import { lyrics } from "./chords";
import { readMeta } from "./meta";

export type Language = "ukrainian" | "russian" | "english";

const UKRAINIAN_ONLY = /[іїєґ]/iu;
const RUSSIAN_ONLY = /[ыэъё]/iu;
const ROMANCE = /[áéíóúñàèìòù]/iu;

// The same rules as the migration script, so app and migrated songs agree.
export function languages(text: string): Language[] {
  const letters = lyrics(readMeta(text).body).match(/\p{L}/gu);
  if (!letters) return [];
  const count = (pattern: RegExp) =>
    letters.filter((letter) => pattern.test(letter)).length;
  const share = letters.length / 4;
  const found: Language[] = [];
  if (count(/\p{Script=Cyrillic}/u) >= share) {
    const ukrainian = count(UKRAINIAN_ONLY);
    const russian = count(RUSSIAN_ONLY);
    if (ukrainian > russian) found.push("ukrainian");
    else if (russian) found.push("russian");
  }
  const latin = count(/\p{Script=Latin}/u);
  if (latin >= share && count(ROMANCE) < latin / 200) found.push("english");
  return found;
}
