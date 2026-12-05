import { lyrics } from "./chords";
import { readMeta } from "./meta";

// й and ї are letters of their own; every other mark is an accent.
export const foldForSearch = (text: string) =>
  text
    .normalize("NFD")
    .toLowerCase()
    .replace(/и\u0306/g, "й")
    .replace(/і\u0308/g, "ї")
    .replace(/\p{M}/gu, "");

export const searchText = (text: string) =>
  foldForSearch(lyrics(readMeta(text).body));
