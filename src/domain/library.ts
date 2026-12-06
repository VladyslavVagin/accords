import { parseSongPath, type SongName } from "./song-name";

export type Sort = "title" | "artist" | "recent";
export type Group<T> = { label: string; songs: (T & SongName)[] };

// A fixed language keeps the order the same on every phone: Latin, then Cyrillic.
const compare = new Intl.Collator("en", { sensitivity: "base", numeric: true })
  .compare;
// Keeps letters with marks apart (Ї after І, Ґ after Г), which compare ignores.
const compareLetters = new Intl.Collator("en", { sensitivity: "accent" })
  .compare;

const letter = (name: string) => {
  const first = name.charAt(0).toUpperCase();
  return /\p{L}/u.test(first) ? first : "#";
};

// One order for titles, letters and artists: by the first letter, names not starting with one last.
function byName(a: string, b: string) {
  const [x, y] = [letter(a), letter(b)];
  return (
    Number(x === "#") - Number(y === "#") ||
    compareLetters(x, y) ||
    compare(a, b)
  );
}

const LABEL: Record<Sort, (song: SongName) => string> = {
  title: (song) => letter(song.title),
  artist: (song) => song.artist,
  recent: () => "",
};

// Groups for the library: by first letter, by artist, or one list with the recent songs first.
// Songs without an artist come last.
export function arrange<T extends { path: string }>(
  songs: T[],
  sort: Sort,
  recent: string[],
): Group<T>[] {
  const rank = new Map(recent.map((path, i) => [path, i]));
  const named = songs
    .map((song) => ({ ...song, ...parseSongPath(song.path) }))
    .sort((a, b) => byName(a.title, b.title) || compare(a.artist, b.artist));
  if (sort === "artist") named.sort((a, b) => byName(a.artist, b.artist));
  if (sort === "recent") {
    const order = (path: string) => rank.get(path) ?? recent.length;
    named.sort((a, b) => order(a.path) - order(b.path));
  }

  const groups = new Map<string, (T & SongName)[]>();
  for (const song of named) {
    const label = LABEL[sort](song);
    const group = groups.get(label);
    if (group) group.push(song);
    else groups.set(label, [song]);
  }
  const noArtist = (label: string) => Number(label === "");
  return [...groups]
    .map(([label, songs]) => ({ label, songs }))
    .sort(
      (a, b) =>
        noArtist(a.label) - noArtist(b.label) || byName(a.label, b.label),
    );
}
