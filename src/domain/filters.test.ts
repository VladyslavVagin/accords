import { describe, expect, it } from "vitest";
import {
  type Facts,
  filtering,
  NO_FILTERS,
  options,
  passes,
  songFacts,
} from "./filters";

const SONG: Facts = {
  favorite: true,
  recent: false,
  unsynced: true,
  artist: "John Newton",
  key: "G",
  tags: ["english", "old"],
};
const NONE: Facts = {
  favorite: false,
  recent: false,
  unsynced: false,
  artist: "",
  key: null,
  tags: [],
};

describe("filters", () => {
  it("lets every song through when none is set", () => {
    expect(filtering(NO_FILTERS)).toBe(false);
    expect(passes(SONG, NO_FILTERS)).toBe(true);
    expect(passes(NONE, NO_FILTERS)).toBe(true);
  });

  it.each([
    ["favorites", true],
    ["recent", false],
    ["unsynced", true],
  ] as const)("keeps the songs that are %s", (filter, kept) => {
    const filters = { ...NO_FILTERS, [filter]: true };
    expect(filtering(filters)).toBe(true);
    expect(passes(SONG, filters)).toBe(kept);
    expect(passes(NONE, filters)).toBe(false);
  });

  it.each([
    ["artists", ["Someone", "John Newton"], ["Someone"]],
    ["keys", ["Am", "G"], ["Am"]],
  ] as const)(
    "keeps the songs with any of the %s chosen",
    (facet, kept, not) => {
      const filters = { ...NO_FILTERS, [facet]: kept };
      expect(filtering(filters)).toBe(true);
      expect(passes(SONG, filters)).toBe(true);
      expect(passes(SONG, { ...NO_FILTERS, [facet]: not })).toBe(false);
      expect(passes(NONE, filters)).toBe(false);
    },
  );

  it("keeps the songs with every tag chosen", () => {
    const tags = (tags: string[]) => ({ ...NO_FILTERS, tags });
    expect(filtering(tags(["old"]))).toBe(true);
    expect(passes(SONG, tags(["english"]))).toBe(true);
    expect(passes(SONG, tags(["english", "old"]))).toBe(true);
    expect(passes(SONG, tags(["english", "christmas"]))).toBe(false);
    expect(passes(NONE, tags(["old"]))).toBe(false);
  });

  it("keeps only the songs that pass every filter set", () => {
    expect(passes(SONG, { ...NO_FILTERS, favorites: true, recent: true })).toBe(
      false,
    );
    expect(passes(SONG, { ...NO_FILTERS, keys: ["G"], tags: ["new"] })).toBe(
      false,
    );
  });

  it("reads the artist, the tags once each, and the key as played", () => {
    const text = "Tags: English, old, english\n\nG  D\nla\n";
    expect(songFacts("John Newton - Amazing Grace.txt", text, 2)).toEqual({
      artist: "John Newton",
      key: "A",
      tags: ["english", "old"],
    });
    expect(songFacts("Song.txt", "Key: A#\n\nla\n", 0).key).toBe("Bb");
    expect(songFacts("Song.txt", "la la\n", 0)).toEqual({
      artist: "",
      key: null,
      tags: [],
    });
  });
});

describe("options", () => {
  const songs: Facts[] = [
    { ...NONE, artist: "Б", key: "Am", tags: ["english", "christmas"] },
    { ...NONE, artist: "A", key: "Am", tags: ["english"], favorite: true },
    { ...NONE, artist: "A", key: "C", tags: ["ukrainian", "christmas"] },
    NONE,
  ];

  it("lists the values of the songs, each with its count", () => {
    expect(options(songs, NO_FILTERS, "artists")).toEqual([
      { value: "A", count: 2 },
      { value: "Б", count: 1 },
    ]);
    expect(options(songs, NO_FILTERS, "keys")).toEqual([
      { value: "Am", count: 2 },
      { value: "C", count: 1 },
    ]);
    expect(options(songs, NO_FILTERS, "tags")).toEqual([
      { value: "christmas", count: 2 },
      { value: "english", count: 2 },
      { value: "ukrainian", count: 1 },
    ]);
  });

  it("counts the songs each would leave, with the other filters", () => {
    const am = { ...NO_FILTERS, artists: ["A"], keys: ["Am"] };
    expect(options(songs, am, "artists")).toEqual([
      { value: "A", count: 1 },
      { value: "Б", count: 1 },
    ]);
    const christmas = { ...NO_FILTERS, tags: ["christmas"] };
    expect(options(songs, christmas, "tags")).toEqual([
      { value: "christmas", count: 2 },
      { value: "english", count: 1 },
      { value: "ukrainian", count: 1 },
    ]);
  });

  it("keeps listing a value chosen with no song left for it", () => {
    const filters = { ...NO_FILTERS, favorites: true, keys: ["C"] };
    expect(options(songs, filters, "keys")).toEqual([
      { value: "Am", count: 1 },
      { value: "C", count: 0 },
    ]);
  });
});
