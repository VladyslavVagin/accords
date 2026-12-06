import { describe, expect, it } from "vitest";
import { type Facts, filtering, NO_FILTERS, passes } from "./filters";

const SONG: Facts = { favorite: true, recent: false, unsynced: true };
const NONE: Facts = { favorite: false, recent: false, unsynced: false };

describe("filters", () => {
  it("lets every song through when none is set", () => {
    expect(filtering(NO_FILTERS)).toBe(false);
    expect(passes(SONG, NO_FILTERS)).toBe(true);
    expect(passes({ ...SONG, favorite: false }, NO_FILTERS)).toBe(true);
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

  it("keeps only the songs that pass every filter set", () => {
    expect(passes(SONG, { ...NO_FILTERS, favorites: true, recent: true })).toBe(
      false,
    );
  });
});
