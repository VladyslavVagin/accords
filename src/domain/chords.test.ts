import { describe, expect, it } from "vitest";
import chordLines from "../../tests/fixtures/chord-lines.json";
import {
  analyzeLine,
  detectNotation,
  firstChord,
  isChord,
  keyName,
  lineChords,
  lyrics,
  sungLines,
  transposeChord,
  transposeLine,
  transposeText,
} from "./chords";

const SHARPS = { hMode: false, useFlats: false };
const FLATS = { hMode: false, useFlats: true };
const H = { hMode: true, useFlats: false };

describe("chord recognition", () => {
  it.each(chordLines)("finds the chords in '$line'", ({ line, chords }) => {
    expect(lineChords(line)).toEqual(chords);
  });

  it("knows a chord on its own", () => {
    const chords = [
      "C",
      "Am7",
      "F#m7b5",
      "Hm",
      "D/F#",
      "Cm(maj7)",
      "Bbdim",
      "G+",
    ];
    for (const chord of chords) expect(isChord(chord)).toBe(true);
    for (const word of ["Am7x", "I", "Hello", "c", "Ам", "C/"]) {
      expect(isChord(word)).toBe(false);
    }
  });

  it("tells chord, section, text and empty lines apart", () => {
    expect(analyzeLine("Am  C").kind).toBe("chords");
    expect(analyzeLine("[Chorus]").kind).toBe("section");
    expect(analyzeLine("Приспів:").kind).toBe("section");
    expect(analyzeLine("Куплет 2").kind).toBe("section");
    expect(analyzeLine("2. Chorus (x2)").kind).toBe("section");
    expect(analyzeLine("Fade out:").kind).toBe("section");
    expect(analyzeLine("Ой у полі тихо").kind).toBe("text");
    expect(analyzeLine("Tags: ukrainian").kind).toBe("text");
    expect(analyzeLine("Capo: 2").kind).toBe("text");
    expect(analyzeLine("one two three four: Am").kind).toBe("chords");
    expect(analyzeLine("one two three four five: Am").kind).toBe("text");
    expect(analyzeLine("   ").kind).toBe("empty");
  });

  it("keeps the column of every chord", () => {
    expect(analyzeLine("  (Am)  C-G")).toEqual({
      kind: "chords",
      tokens: [
        {
          start: 2,
          end: 6,
          text: "(Am)",
          parts: [{ text: "(" }, { text: "Am", chord: true }, { text: ")" }],
        },
        {
          start: 8,
          end: 11,
          text: "C-G",
          parts: [
            { text: "C", chord: true },
            { text: "-" },
            { text: "G", chord: true },
          ],
        },
      ],
    });
  });

  it("keeps a label before the chords as plain text", () => {
    expect(analyzeLine("Key: Am")).toEqual({
      kind: "chords",
      labelEnd: 4,
      tokens: [
        { start: 0, end: 4, text: "Key:", parts: [{ text: "Key:" }] },
        { start: 5, end: 7, text: "Am", parts: [{ text: "Am", chord: true }] },
      ],
    });
  });
});

describe("notation", () => {
  it("finds H notation and a preference for flats", () => {
    expect(detectNotation("H7  E\nla la\nBb Eb")).toEqual({
      hMode: true,
      useFlats: true,
    });
    expect(detectNotation("Am/Eb  Ab  F#")).toEqual(FLATS);
    expect(detectNotation("C/H")).toEqual(H);
    expect(detectNotation("Eb  F#\nAm")).toEqual(SHARPS);
  });

  it("reads only chord lines", () => {
    expect(detectNotation("H is here\nBb and Eb are notes\nAm")).toEqual(
      SHARPS,
    );
  });
});

describe("transpose a chord", () => {
  it("moves the root and the bass note", () => {
    expect(transposeChord("Am", 2, SHARPS)).toBe("Bm");
    expect(transposeChord("Am", -2, SHARPS)).toBe("Gm");
    expect(transposeChord("F#m7b5", 1, SHARPS)).toBe("Gm7b5");
    expect(transposeChord("D/F#", 2, SHARPS)).toBe("E/G#");
    expect(transposeChord("B", 1, SHARPS)).toBe("C");
    expect(transposeChord("Cm(maj7)", 12, SHARPS)).toBe("Cm(maj7)");
    expect(transposeChord("Ab", -13, SHARPS)).toBe("G");
  });

  it("writes flats when the song uses them", () => {
    expect(transposeChord("C", 1, FLATS)).toBe("Db");
    expect(transposeChord("A#", 0, FLATS)).toBe("A#");
    expect(transposeChord("G#7", 1, FLATS)).toBe("A7");
    expect(transposeChord("C#", 1, FLATS)).toBe("D");
    expect(transposeChord("E", 1, FLATS)).toBe("F");
    expect(transposeChord("F", 1, FLATS)).toBe("Gb");
  });

  it("keeps H notation, where B means B flat", () => {
    expect(transposeChord("Am", 2, H)).toBe("Hm");
    expect(transposeChord("H7", 1, H)).toBe("C7");
    expect(transposeChord("B", 1, H)).toBe("H");
    expect(transposeChord("Bb", 1, H)).toBe("H");
    expect(transposeChord("C", -2, H)).toBe("B");
    expect(transposeChord("C/H", 2, H)).toBe("D/C#");
    expect(transposeChord("F/B", 1, H)).toBe("F#/H");
    expect(transposeChord("Eb", 1, { hMode: true, useFlats: true })).toBe("E");
  });

  it("leaves anything that is not a chord", () => {
    expect(transposeChord("x2", 3, SHARPS)).toBe("x2");
  });
});

describe("transpose a song", () => {
  it("keeps every chord above the same column", () => {
    expect(transposeLine("Am      C   G", 2, SHARPS)).toBe("Bm      D   A");
    expect(transposeLine("  F#  A", -1, SHARPS)).toBe("  F   G#");
    expect(transposeLine("Intro: (Am) x2", 3, SHARPS)).toBe("Intro: (Cm) x2");
    expect(transposeLine("Am-Dm-E", 2, SHARPS)).toBe("Bm-Em-F#");
  });

  it("moves the next chord only when a longer chord needs the room", () => {
    expect(transposeLine("E F G", 1, SHARPS)).toBe("F F# G#");
  });

  it("leaves lyric lines alone", () => {
    expect(transposeLine("Am I wrong", 2, SHARPS)).toBe("Am I wrong");
  });

  it("transposes the whole song in its own notation", () => {
    const song = "Key: Am\nH7\tE\r\nОй у полі\r\nAm\n";
    expect(transposeText(song, 1)).toBe("Key: Bm\nC7      F\nОй у полі\nBm\n");
    expect(transposeText(song, 0)).toBe(song);
  });

  it("keeps the lyrics without the chord lines", () => {
    expect(lyrics("[Chorus]\r\nAm  C\nla la\n\nKey: Am\n(G) x2")).toBe(
      "[Chorus]\nla la\n",
    );
  });

  it("gives the lines sung, without chord lines and section labels", () => {
    expect(sungLines("[Chorus]\r\nAm  C\nla la\nПриспів:\n\n(G) x2")).toEqual([
      "la la",
      "",
    ]);
  });

  it("finds the first chord of a song", () => {
    expect(firstChord("Song\n\nIntro: (Hm) x2\nla\nE")).toBe("Hm");
    expect(firstChord("no chords here")).toBeNull();
  });
});

describe("key names", () => {
  it("names a key one way, as keys are written, whatever the notation or the chord", () => {
    expect(keyName("A#", 0, "")).toBe("Bb");
    expect(keyName("Bb", 0, "")).toBe("Bb");
    expect(keyName("C#", 0, "")).toBe("Db");
    expect(keyName("Abm", 0, "")).toBe("G#m");
    expect(keyName("D#m", 0, "")).toBe("Ebm");
    expect(keyName("A#m", 0, "")).toBe("Bbm");
    expect(keyName("Hm", 0, "Hm  E\n")).toBe("Bm");
    expect(keyName("Bm", 0, "Bm  E\n")).toBe("Bm");
    expect(keyName("Am7", 0, "")).toBe("Am");
    expect(keyName("Amin", 0, "")).toBe("Am");
    expect(keyName("Amaj7", 0, "")).toBe("A");
    expect(keyName("AM7", 0, "")).toBe("A");
    expect(keyName("G/B", 0, "")).toBe("G");
  });

  it("names each of the twelve major and minor keys", () => {
    const keys = (chord: string) =>
      Array.from({ length: 12 }, (_, steps) => keyName(chord, steps, ""));
    expect(keys("C")).toEqual("C Db D Eb E F F# G Ab A Bb B".split(" "));
    expect(keys("Cm")).toEqual(
      "Cm C#m Dm Ebm Em Fm F#m Gm G#m Am Bbm Bm".split(" "),
    );
  });

  it("reads a bare B as B flat in a song written with H", () => {
    expect(keyName("B", 0, "B  H  E\n")).toBe("Bb");
    expect(keyName("B", 0, "B  E\n")).toBe("B");
  });

  it("moves the key by the steps", () => {
    expect(keyName("G", 2, "")).toBe("A");
    expect(keyName("A", 1, "A  H\n")).toBe("Bb");
    expect(keyName("C", -1, "")).toBe("B");
    expect(keyName("Am", -1, "")).toBe("G#m");
    expect(keyName("B", 1, "B  H\n")).toBe("B");
  });

  it("has no name for what is not a chord", () => {
    expect(keyName("x", 0, "")).toBeNull();
  });
});
