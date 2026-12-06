import MiniSearch, { type SearchResult } from "minisearch";
import { analyzeLine, splitLines } from "@/domain/chords";
import { readMeta } from "@/domain/meta";
import { foldForSearch, words } from "@/domain/search-text";
import { parseSongPath } from "@/domain/song-name";
import type { LocalSong } from "./db";

// terms: the words found, folded; line: the lyric line with most of the words typed.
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

// In the order they rank.
const FIELDS = ["title", "artist", "tags", "lyrics"];

// The words sung: no chord lines, and no section labels such as Приспів: or [Bridge].
const sung = (body: string) =>
  splitLines(body).filter((line) => {
    const { kind } = analyzeLine(line);
    return kind !== "chords" && kind !== "section";
  });

function toDoc(song: LocalSong): Doc {
  const { title, artist } = parseSongPath(song.path);
  const { meta, body } = readMeta(song.text);
  const lines = sung(body);
  return {
    id: song.path,
    song,
    title: foldForSearch(title),
    artist: foldForSearch(artist),
    tags: foldForSearch(meta.tags.join(" ")),
    lyrics: foldForSearch(lines.join("\n")),
    lines,
  };
}

// A word typed is found as itself or as the start of a longer one, else through a typo.
const sure = (term: string, typed: string[]) =>
  typed.some((word) => term.startsWith(word));

// Title first, then artist, tags and lyrics, by the best field a word was found in without a
// typo; songs found only through a typo last. MiniSearch's score orders the songs of a rank.
const rank = ({ terms, queryTerms, match }: SearchResult) =>
  Math.min(
    ...terms
      .filter((term) => sure(term, queryTerms))
      .flatMap((term) => match[term]!.map((field) => FIELDS.indexOf(field))),
    FIELDS.length,
  );

// The first line with every word typed, else the one with the most. Each word typed is
// matched by the lyric terms it found, or by those found through a typo.
function matchedLine(doc: Doc, terms: string[], typed: string[]) {
  const typos = terms.filter((term) => !sure(term, typed));
  const groups = typed
    .map((word) => {
      const own = terms.filter((term) => term.startsWith(word));
      return own.length ? own : typos;
    })
    .filter((group) => group.length);
  let best = -1;
  let most = 0;
  for (const [i, line] of doc.lyrics.split("\n").entries()) {
    const own = new Set(words(line));
    const found = groups.filter((group) => group.some((t) => own.has(t)));
    if (found.length > most) [best, most] = [i, found.length];
    if (most === groups.length) break;
  }
  return best < 0 ? null : doc.lines[best]!.trim();
}

// One index; each search first brings it up to date with the songs given, indexing again only
// the songs whose text changed. update does that ahead, in slices, so nothing waits for it.
export function searchIndex() {
  const index = new MiniSearch<Doc>({
    fields: FIELDS,
    // Each word counts once per field: a repeated chorus would cost time and add little.
    tokenize: (text) => [...new Set(words(text))],
    processTerm: (term) => term,
    searchOptions: {
      boost: { title: 3, artist: 2, tags: 2 },
      prefix: true,
      // A shorter word with a typo would match too many others: тихо would find лихо.
      fuzzy: (term) => term.length > 4 && 0.2,
      combineWith: "AND",
    },
  });
  const docs = new Map<string, Doc>();

  // Given until, a performance.now() time, it stops once that has passed and answers false;
  // called again, it goes on where it stopped. Each call indexes at least one song, so the
  // calls always get through.
  function update(songs: LocalSong[], until = Infinity) {
    let indexed = false;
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
      if (indexed && performance.now() > until) return false;
      indexed = true;
      const next = toDoc(song);
      if (doc) index.replace(next);
      else index.add(next);
      docs.set(song.path, next);
    }
    return true;
  }

  // null for a text with no word to look for.
  function search(songs: LocalSong[], text: string): Hit[] | null {
    const query = foldForSearch(text);
    if (words(query).length === 0) return null;
    update(songs);
    return index
      .search(query)
      .map((result) => ({ result, rank: rank(result) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ result }) => {
        const doc = docs.get(result.id)!;
        const inLyrics = result.terms.filter((term) =>
          result.match[term]!.includes("lyrics"),
        );
        return {
          song: doc.song,
          terms: result.terms,
          line: inLyrics.length
            ? matchedLine(doc, inLyrics, result.queryTerms)
            : null,
        };
      });
  }

  return { update, search };
}
