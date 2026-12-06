import { firstChord, keyName } from "./chords";
import { byName } from "./library";
import { readMeta } from "./meta";
import { parseSongPath } from "./song-name";

export type Filters = {
  favorites: boolean;
  recent: boolean;
  unsynced: boolean;
  artists: string[];
  keys: string[];
  tags: string[];
};
export type Facet = "artists" | "keys" | "tags";

// What the filters look at in a song.
export type Facts = {
  favorite: boolean;
  recent: boolean;
  unsynced: boolean;
  artist: string;
  key: string | null;
  tags: string[];
};

export const NO_FILTERS: Filters = {
  favorites: false,
  recent: false,
  unsynced: false,
  artists: [],
  keys: [],
  tags: [],
};

const VALUES: Record<Facet, (facts: Facts) => string[]> = {
  artists: (facts) => (facts.artist ? [facts.artist] : []),
  keys: (facts) => (facts.key ? [facts.key] : []),
  tags: (facts) => facts.tags,
};

export const filtering = (filters: Filters) =>
  filters.favorites ||
  filters.recent ||
  filters.unsynced ||
  filters.artists.length > 0 ||
  filters.keys.length > 0 ||
  filters.tags.length > 0;

// A song has one artist and one key, so any of those chosen will do; it needs every tag chosen.
function chosen(facts: Facts, filters: Filters, facet: Facet) {
  const values = VALUES[facet](facts);
  const has = (value: string) => values.includes(value);
  return facet === "tags"
    ? filters.tags.every(has)
    : !filters[facet].length || filters[facet].some(has);
}

// A song passes every filter set.
export const passes = (facts: Facts, filters: Filters) =>
  (!filters.favorites || facts.favorite) &&
  (!filters.recent || facts.recent) &&
  (!filters.unsynced || facts.unsynced) &&
  chosen(facts, filters, "artists") &&
  chosen(facts, filters, "keys") &&
  chosen(facts, filters, "tags");

// The key as played here, named one way for every song; the tags without capitals, as people
// type them either way.
export function songFacts(path: string, text: string, steps: number) {
  const { meta, body } = readMeta(text);
  const key = meta.key ?? firstChord(body);
  return {
    artist: parseSongPath(path).artist,
    key: key && keyName(key, steps, body),
    tags: [...new Set(meta.tags.map((tag) => tag.toLowerCase()))],
  };
}

// The values to choose from, each with the songs it would leave once the other filters
// apply. A value chosen stays, even with no song left for it.
export function options(songs: Facts[], filters: Filters, facet: Facet) {
  const others = facet === "tags" ? filters : { ...filters, [facet]: [] };
  const counts = new Map(filters[facet].map((value) => [value, 0]));
  for (const facts of songs) {
    if (!passes(facts, others)) continue;
    for (const value of VALUES[facet](facts)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => byName(a.value, b.value));
}
