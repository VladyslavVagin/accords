import { isChord } from "./chords";
import { languages } from "./language";
import { readMeta, writeMeta } from "./meta";
import {
  cleanName,
  isSafeSongPath,
  parseSongPath,
  songPath,
} from "./song-name";

// What the New song form holds. Duplicate and Import fill it in from a song.
export type Draft = {
  artist: string;
  title: string;
  key: string;
  tags: string;
  text: string;
};

// What to fix first, and in which field.
export type Problem = { field: keyof Draft; problem: string };

export const NEW_SONG: Draft = {
  artist: "",
  title: "",
  key: "",
  tags: "new",
  text: "",
};

const WORD = /[\p{L}\p{N}]/u;
const pcLines = (text: string) => text.replace(/\r\n?/g, "\n");

// Once each, whatever the capitals: the first spelling stays.
function unique(tags: string[]) {
  const seen = new Set<string>();
  return tags.filter((tag) => {
    const name = tag.toLowerCase();
    if (!tag || seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}

// The form keeps the key and tags in fields of their own; other info lines stay in the text.
export function draftOf(name: string, text: string): Draft {
  const { artist, title } = parseSongPath(name.replace(/\.txt$/i, ".txt"));
  const { meta, body } = readMeta(pcLines(text));
  return {
    artist,
    title,
    key: meta.key ?? "",
    tags: unique(["new", ...meta.tags]).join(", "),
    // The blank line under the info lines comes back on Save.
    text: meta.capo
      ? writeMeta({ meta: { tags: [], key: null, capo: meta.capo }, body })
      : body.replace(/^\n+/, ""),
  };
}

// The song the form makes, or the field to fix first. The tags typed go first, then those
// of info lines pasted into the text, then the languages of the lyrics.
export function songFromForm(
  draft: Draft,
): { path: string; text: string } | Problem {
  const key = draft.key.trim();
  if (!WORD.test(draft.title)) {
    return { field: "title", problem: "Write a title." };
  }
  if (draft.artist.trim() && !WORD.test(draft.artist)) {
    const problem =
      "Write the artist with letters or numbers, or leave it empty.";
    return { field: "artist", problem };
  }
  if (key && !isChord(key)) {
    const problem = "Write the key as a chord, like Am or F#.";
    return { field: "key", problem };
  }
  const path = songPath({ folder: "", ...draft });
  // The file name parts the artist from the title at its first " - ".
  const artist = cleanName(draft.artist);
  if (parseSongPath(path).artist !== artist) {
    return artist
      ? {
          field: "artist",
          problem: 'Write the artist without " - ": it comes before the title.',
        }
      : {
          field: "title",
          problem: 'Fill in the artist, or write the title without " - ".',
        };
  }
  if (!isSafeSongPath(path)) {
    return { field: "title", problem: "Make the title shorter." };
  }
  const { meta, body } = readMeta(pcLines(draft.text));
  const tags = unique(
    [...draft.tags.split(","), ...meta.tags, ...languages(body)].map((tag) =>
      tag.trim(),
    ),
  );
  const info = { tags, key: key || meta.key, capo: meta.capo };
  const apart = writeMeta({ meta: info, body: "" }) && !body.startsWith("\n");
  return {
    path,
    text: writeMeta({ meta: info, body: (apart ? "\n" : "") + body }),
  };
}
