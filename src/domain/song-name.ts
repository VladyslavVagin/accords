export type SongName = { folder: string; artist: string; title: string };

// Windows-safe, so the songs can always be checked out on a PC.
const UNSAFE = /[\\/:*?"<>|\x00-\x1f\x7f]/g;
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const squeeze = (text: string) => text.trim().replace(/\s+/g, " ");

// Without the signs a PC can't take in a name.
export const cleanName = (text: string) =>
  squeeze(squeeze(text).replace(UNSAFE, "").normalize("NFC"));

export function fileName(artist: string, title: string): string {
  const name = artist.trim() ? `${artist} - ${title}` : title;
  const stem = cleanName(name).replace(/[. ]+$/, "");
  return `${stem}${RESERVED.test(stem) ? "_" : ""}.txt`;
}

// Windows also reserves CON.anything, and drops trailing dots and spaces from names.
const safePart = (part: string) =>
  part.search(UNSAFE) < 0 &&
  !/^$|[. ]$/.test(part) &&
  !RESERVED.test(part.split(".")[0]!.trimEnd());

export const isSafeSongPath = (path: string) =>
  path.length <= 200 &&
  path.isWellFormed() &&
  path.normalize("NFC") === path &&
  /[^/]\.txt$/.test(path) &&
  path.split("/").every(safePart);

export function parseSongPath(path: string): SongName {
  const slash = path.lastIndexOf("/");
  const stem = path.slice(slash + 1).replace(/\.txt$/, "");
  const dash = stem.indexOf(" - ");
  return {
    folder: path.slice(0, Math.max(slash, 0)),
    artist: dash < 0 ? "" : stem.slice(0, dash),
    title: dash < 0 ? stem : stem.slice(dash + 3),
  };
}

export const songPath = ({ folder, artist, title }: SongName) =>
  (folder ? `${folder}/` : "") + fileName(artist, title);
