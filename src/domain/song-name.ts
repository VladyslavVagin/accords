export type SongName = { folder: string; artist: string; title: string };

// Windows-safe, so the songs can always be checked out on a PC.
const UNSAFE = /[\\/:*?"<>|\x00-\x1f\x7f]/g;
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const squeeze = (text: string) => text.trim().replace(/\s+/g, " ");

export function fileName(artist: string, title: string): string {
  const name = artist.trim() ? `${artist} - ${title}` : title;
  const safe = squeeze(squeeze(name).replace(UNSAFE, "").normalize("NFC"));
  const stem = safe.replace(/[. ]+$/, "");
  return `${stem}${RESERVED.test(stem) ? "_" : ""}.txt`;
}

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
