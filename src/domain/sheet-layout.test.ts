import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyzeLine } from "./chords";
import { layoutSong, longestLine, type Piece } from "./sheet-layout";

const fixture = "../../tests/fixtures/songs/John Newton - Amazing Grace.txt";
const amazingGrace = readFileSync(new URL(fixture, import.meta.url), "utf8");
const longSong = [
  "Am              F               C               G               Am",
  "Walking down the empty road, I hear the wind and the rain, and I know that I am home again",
].join("\n");

function chordsOverLetters(chords: string, lyrics: string) {
  const info = analyzeLine(chords);
  if (info.kind !== "chords") return [];
  return info.tokens
    .filter((token) => token.parts.some((part) => part.chord))
    .map((token) => `${token.text}@${lyrics[token.start] ?? " "}`);
}

function pairsOf(song: string) {
  const lines = song.split("\n").map((line) => line.trimEnd());
  return lines.flatMap((line, i) => {
    const next = lines[i + 1] ?? "";
    const isPair =
      analyzeLine(line).kind === "chords" && analyzeLine(next).kind === "text";
    return isPair ? [{ chords: line, lyrics: next }] : [];
  });
}

const letters = (text: string) => text.replace(/\s/g, "");

function checkWrapping(song: string, maxCols: number) {
  const wrapped = layoutSong(song, { maxCols }).flatMap((block) =>
    block.type === "pair" ? [block.pieces] : [],
  );
  const original = pairsOf(song);

  expect(wrapped.map((pieces) => pieces.flatMap(overLetters))).toEqual(
    original.map((pair) => chordsOverLetters(pair.chords, pair.lyrics)),
  );
  expect(
    wrapped.map((pieces) => letters(pieces.map((p) => p.lyrics).join(""))),
  ).toEqual(original.map((pair) => letters(pair.lyrics)));
  for (const piece of wrapped.flat()) {
    expect(
      Math.max(piece.chords.length, piece.lyrics.length),
    ).toBeLessThanOrEqual(maxCols);
  }
  return wrapped.flat().length;
}

const overLetters = (piece: Piece) =>
  chordsOverLetters(piece.chords, piece.lyrics);

describe("sheet layout", () => {
  it("turns lines into chord and lyric pairs, sections and plain lines", () => {
    expect(layoutSong("[Chorus]\nAm  C\nla la\n\n(G) x2")).toEqual([
      { type: "line", kind: "section", text: "[Chorus]", spans: [] },
      {
        type: "pair",
        pieces: [
          {
            chords: "Am  C",
            lyrics: "la la",
            spans: [
              [0, 2],
              [4, 5],
            ],
            cont: false,
          },
        ],
      },
      { type: "line", kind: "empty", text: "", spans: [] },
      { type: "line", kind: "chords", text: "(G) x2", spans: [[1, 2]] },
    ]);
  });

  it("expands tabs, trims line ends and transposes", () => {
    const [pair] = layoutSong("H7\tE  \r\nОй\tу полі ", { steps: 1 });
    expect(pair).toEqual({
      type: "pair",
      pieces: [
        {
          chords: "C7      F",
          lyrics: "Ой      у полі",
          spans: [
            [0, 2],
            [8, 9],
          ],
          cont: false,
        },
      ],
    });
  });

  it("wraps a pair together at spaces in the lyrics", () => {
    const song = "C       G       Am\nOne two three four five six";
    const [pair] = layoutSong(song, { maxCols: 12 });
    expect(pair).toEqual({
      type: "pair",
      pieces: [
        { chords: "C", lyrics: "One two", spans: [[0, 1]], cont: false },
        {
          chords: "G       Am",
          lyrics: "three four",
          spans: [
            [0, 1],
            [8, 10],
          ],
          cont: true,
        },
        { chords: "", lyrics: "five six", spans: [], cont: true },
      ],
    });
  });

  it("never splits a chord, even one wider than the screen", () => {
    const [pair] = layoutSong("Am7sus4 C\nAbcdefghijk", { maxCols: 5 });
    expect(pair).toMatchObject({
      pieces: [
        { chords: "Am7sus4", lyrics: "Abcdefg" },
        { chords: " C", lyrics: "hijk" },
      ],
    });
  });

  it("keeps a wide chord at the end of a line in one piece", () => {
    const [pair] = layoutSong("Am7sus4\nla", { maxCols: 5 });
    expect(pair).toEqual({
      type: "pair",
      pieces: [
        { chords: "Am7sus4", lyrics: "la", spans: [[0, 7]], cont: false },
      ],
    });
  });

  it("breaks inside a long word when no space is near the edge", () => {
    const [pair] = layoutSong("C\nAbcdefghijklmnop", { maxCols: 10 });
    expect(pair).toMatchObject({
      pieces: [
        { chords: "C", lyrics: "Abcdefghij" },
        { chords: "", lyrics: "klmnop" },
      ],
    });
  });

  it.each([30, 40, 60])(
    "keeps every chord above the same letter at %i columns",
    (maxCols) => {
      expect(checkWrapping(longSong, maxCols)).toBeGreaterThan(1);
      checkWrapping(amazingGrace, maxCols);
    },
  );

  it("measures the longest line for fit to width", () => {
    const lengths = amazingGrace
      .split("\n")
      .map((line) => line.trimEnd().length);
    expect(longestLine(layoutSong(amazingGrace))).toBe(Math.max(...lengths));
    expect(
      longestLine(layoutSong(amazingGrace, { maxCols: 30 })),
    ).toBeLessThanOrEqual(30);
  });
});
