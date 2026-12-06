import MiniSearch from "minisearch";
import { lyrics } from "@/domain/chords";
import { readMeta } from "@/domain/meta";
import { foldForSearch, words } from "@/domain/search-text";
import { parseSongPath } from "@/domain/song-name";
import type { LocalSong } from "./db";

// terms: the words found, folded; line: the lyric line with most of them.
export type Hit = { song: LocalSong; terms: string[]; line: string | null };

// The fields are folded once here, so the index takes words as they are.
type Doc = {
  id: string;
  song: LocalSong;
  title: string;
  artist: string;
  tags: string;
  lyrics: string;
  lines: string[];
};

function toDoc(song: LocalSong): Doc {
  const { title, artist } = parseSongPath(song.path);
  const { meta, body } = readMeta(song.text);
  const text = lyrics(body);
  return {
    id: song.path,
    song,
    title: foldForSearch(title),
    artist: foldForSearch(artist),
    tags: foldForSearch(meta.tags.join(" ")),
    lyrics: foldForSearch(text),
    lines: text.split("\n"),
  };
}

// The first line with as many of the terms as wanted, else the one with the most.
function matchedLine(doc: Doc, terms: string[], wanted: number) {
  let best = -1;
  let most = 0;
  for (const [i, line] of doc.lyrics.split("\n").entries()) {
    const own = new Set(words(line));
    const found = terms.filter((term) => own.has(term)).length;
    if (found > most) [best, most] = [i, found];
    if (most >= wanted) break;
  }
  return best < 0 ? null : doc.lines[best]!.trim();
}

// One index, brought up to date on each search: a song is indexed again only when its text
// changed. Answers null for a text with no word to look for.
export function songSearch() {
  const index = new MiniSearch<Doc>({
    fields: ["title", "artist", "tags", "lyrics"],
    tokenize: words,
    processTerm: (term) => term,
    searchOptions: {
      boost: { title: 3, artist: 2, tags: 2 },
      prefix: true,
      // A shorter word with a typo would match too many others.
      fuzzy: (term) => term.length > 3 && 0.2,
      combineWith: "AND",
    },
  });
  const docs = new Map<string, Doc>();

  function update(songs: LocalSong[]) {
    const paths = new Set(songs.map((song) => song.path));
    for (const path of docs.keys()) {
      if (!paths.has(path)) {
        index.discard(path);
        docs.delete(path);
      }
    }
    for (const song of songs) {
      const doc = docs.get(song.path);
      if (doc?.song.text === song.text) {
        doc.song = song;
        continue;
      }
      const next = toDoc(song);
      if (doc) index.replace(next);
      else index.add(next);
      docs.set(song.path, next);
    }
  }

  return (songs: LocalSong[], text: string): Hit[] | null => {
    const query = foldForSearch(text);
    if (words(query).length === 0) return null;
    update(songs);
    return index.search(query).map((result) => {
      const doc = docs.get(result.id)!;
      const inLyrics = result.terms.filter((term) =>
        result.match[term]!.includes("lyrics"),
      );
      return {
        song: doc.song,
        terms: result.terms,
        line: inLyrics.length
          ? matchedLine(doc, inLyrics, result.queryTerms.length)
          : null,
      };
    });
  };
}
