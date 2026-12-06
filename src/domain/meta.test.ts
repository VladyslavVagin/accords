import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { playedKey, readMeta, writeMeta, type Meta } from "./meta";

const NONE: Meta = { tags: [], key: null, capo: null };
const songs = [
  "John Newton - Amazing Grace.txt",
  "Тестовий гурт - Ранок.txt",
].map((name) =>
  readFileSync(
    new URL(`../../tests/fixtures/songs/${name}`, import.meta.url),
    "utf8",
  ),
);

describe("info lines", () => {
  it("reads the tags, key and capo lines at the top", () => {
    const song = "Tags: russian, old\nKey: Am\nCapo: 2\n\nAm  C\nла-ла\n";
    expect(readMeta(song)).toEqual({
      meta: { tags: ["russian", "old"], key: "Am", capo: 2 },
      body: "\nAm  C\nла-ла\n",
    });
  });

  it("reads Ukrainian names in any case and order", () => {
    const song = "капо: 3\r\nТЕГИ: ukrainian\r\nТональність:  Hm \r\nОй у полі";
    expect(readMeta(song)).toEqual({
      meta: { tags: ["ukrainian"], key: "Hm", capo: 3 },
      body: "Ой у полі",
    });
  });

  it("leaves lines that only look like info lines in the text", () => {
    for (const song of [
      "Капо на 4-м ладу.\nTags: old",
      "Key: of my heart\nla la",
      "Capo: two\nla la",
      "\nTags: old",
    ]) {
      expect(readMeta(song)).toEqual({ meta: NONE, body: song });
    }
  });

  it("writes the lines it has values for", () => {
    const body = "Ой у полі\n";
    expect(writeMeta({ meta: NONE, body })).toBe(body);
    expect(
      writeMeta({
        meta: { tags: ["ukrainian", "new"], key: null, capo: 0 },
        body,
      }),
    ).toBe("Tags: ukrainian, new\nОй у полі\n");
    expect(
      writeMeta({ meta: { tags: ["old"], key: "Hm", capo: 2 }, body }),
    ).toBe("Tags: old\nKey: Hm\nCapo: 2\nОй у полі\n");
  });

  it("keeps the text except the info lines through write and read", () => {
    const meta: Meta = { tags: ["english", "mine"], key: "G", capo: 1 };
    for (const song of songs) {
      const { body } = readMeta(song);
      expect(song.endsWith(body)).toBe(true);
      expect(readMeta(writeMeta({ meta, body }))).toEqual({ meta, body });
      expect(writeMeta(readMeta(song))).toBe(song);
    }
  });
});

describe("the key as played", () => {
  it("takes the Key line, moved by the transpose steps", () => {
    expect(playedKey("Key: Am\n\nC  G\nla\n", 0)).toBe("Am");
    expect(playedKey("Key: Am\n\nC  G\nla\n", 2)).toBe("Bm");
  });

  it("takes the first chord when there is no Key line", () => {
    expect(playedKey("Tags: old\n\nG  D\nla\n", -2)).toBe("F");
  });

  it("writes it the way the song writes its chords", () => {
    expect(playedKey("Key: Hm\n\nHm  E\nla\n", 1)).toBe("Cm");
    expect(playedKey("Bb  Eb\nla\n", 2)).toBe("C");
    expect(playedKey("Bb  Eb\nla\n", 1)).toBe("B");
  });

  it("is none for a song without chords", () => {
    expect(playedKey("la la\n", 3)).toBeNull();
  });
});
