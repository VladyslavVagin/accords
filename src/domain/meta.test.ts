import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type Meta,
  nextKey,
  playedKey,
  stepsTo,
  readMeta,
  transposeSong,
  withCapo,
  withTags,
  writeMeta,
} from "./meta";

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

describe("a song saved in the key it is played in", () => {
  it("moves the chords and the Key line, and keeps the rest", () => {
    expect(
      transposeSong("Tags: new\nKey: Hm\nCapo: 2\n\nHm  E\nla la\n", 1),
    ).toBe("Tags: new\nKey: Cm\nCapo: 2\n\nCm  F\nla la\n");
  });

  it("leaves H notation when no H is left, so a bare B is never read as B natural", () => {
    expect(transposeSong("Key: Em\n\nEm   H7   G    C\nla\n", 3)).toBe(
      "Key: Gm\n\nGm   D7   A#   D#\nla\n",
    );
    expect(transposeSong("A   G#  Hm\nla\n", 2)).toBe("H   B   C#m\nla\n");
  });

  it("gets no Key line when it had none", () => {
    expect(transposeSong("Am\nla\n", -2)).toBe("Gm\nla\n");
  });
});

describe("tags typed in", () => {
  it("are split at commas, once each, and replace the old ones", () => {
    expect(
      withTags(
        "Tags: old\nKey: G\n\nG\nla\n",
        " english, , christmas ,english",
      ),
    ).toBe("Tags: english, christmas\nKey: G\n\nG\nla\n");
  });

  it("take the Tags line away when there are none", () => {
    expect(withTags("Tags: old\nKey: G\n\nG\n", " ")).toBe("Key: G\n\nG\n");
  });
});

describe("a key chosen with Key − / +", () => {
  const song = "Key: Am\n\nAm      C\nla\n";
  // In H notation a bare B is B flat.
  const hSong = "B       H\nla\n";

  it("moves from the song's key, or from the one chosen before, named one way", () => {
    expect(nextKey(song, null, 2)).toBe("Bm");
    expect(nextKey(song, "Bm", -3)).toBe("G#m");
    expect(nextKey("G\nla\n", null, -1)).toBe("F#");
    expect(nextKey(hSong, null, 1)).toBe("B");
    expect(nextKey(hSong, "B", 1)).toBe("C");
    expect(nextKey("la la\n", null, 1)).toBeNull();
  });

  it("is so many steps from the song's key, none when the song can't be moved to it", () => {
    expect(stepsTo(song, "Bm")).toBe(2);
    expect(stepsTo(song, "G#m")).toBe(11);
    expect(stepsTo(song, "Am")).toBe(0);
    expect(stepsTo(song, "C")).toBe(0);
    expect(stepsTo(hSong, "B")).toBe(1);
    expect(stepsTo("la la\n", "C")).toBe(0);
  });
});

describe("the capo chosen", () => {
  it("is written after the tags and key, in place of the old one", () => {
    expect(withCapo("Tags: old\nKey: G\n\nG\nla\n", 3)).toBe(
      "Tags: old\nKey: G\nCapo: 3\n\nG\nla\n",
    );
    expect(withCapo("Капо: 5\nAm\nla\n", 2)).toBe("Capo: 2\nAm\nla\n");
  });

  it("takes the Capo line away when there is none", () => {
    expect(withCapo("Key: G\nCapo: 2\n\nG\n", null)).toBe("Key: G\n\nG\n");
  });
});
