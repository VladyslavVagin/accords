import { lyrics } from "./chords";
import { readMeta } from "./meta";

// й and ї are letters of their own; every other mark is an accent.
export const foldForSearch = (text: string) =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^йї]/gu, (char) => char.normalize("NFD").replace(/\p{M}/gu, ""));

export const searchText = (text: string) =>
  foldForSearch(lyrics(readMeta(text).body));
