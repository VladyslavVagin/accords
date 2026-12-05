import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyzeLine, lineChords } from "./chords";
import { layoutSong, longestLine } from "./sheet-layout";

const fixture = "../../tests/fixtures/songs/John Newton - Amazing Grace.txt";
const amazingGrace = readFileSync(new URL(fixture, import.meta.url), "utf8");
const longSong = [
  "Am              F               C               G               Am",
  "Walking down the empty road, I hear the wind and the rain, and I know that I am home again",
  "Am7  Dm7  G7sus4  Cmaj7  Fmaj7  Bm7b5  E7  Am7  Dm7  G7sus4  Cmaj7  Fmaj7  E7",
  "Every little word I sing tonight is for you and only you, my dear old friend",
  "D              A           G D Em   D               A",
  "Over the hills and far away   we go on singing all day long",
].join("\n");
const NBSP = String.fromCharCode(0xa0);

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

const piecesOf = (song: string, maxCols: number) =>
  layoutSong(song, { maxCols }).flatMap((block) =>
    block.type === "pair" ? block.pieces : [],
  );

function checkWrapping(song: string, maxCols: number) {
  const wrapped = layoutSong(song, { maxCols }).flatMap((block) =>
    block.type === "pair" ? [block.pieces] : [],
  );
  const original = pairsOf(song);
  expect(wrapped).toHaveLength(original.length);

  original.forEach(({ chords, lyrics }, i) => {
    const pieces = wrapped[i]!;
    let end = 0;
    for (const { chords: top, lyrics: bottom, offset } of pieces) {
      expect(offset).toBeGreaterThanOrEqual(end);
      expect(chords.slice(offset, offset + top.length)).toBe(top);
      expect(lyrics.slice(offset, offset + bottom.length)).toBe(bottom);
      end = offset + Math.max(top.length, bottom.length);
    }
    const joined = (key: "chords" | "lyrics") =>
      letters(pieces.map((piece) => piece[key]).join(""));
    expect(joined("chords")).toBe(letters(chords));
    expect(joined("lyrics")).toBe(letters(lyrics));
    expect(pieces.flatMap((piece) => lineChords(piece.chords))).toEqual(
      lineChords(chords),
    );
    for (const piece of pieces) {
      const width = Math.max(piece.chords.length, piece.lyrics.length);
      expect(width).toBeLessThanOrEqual(maxCols);
    }
    const words = (text: string) => text.split(/\s+/).filter(Boolean);
    expect(pieces.flatMap((piece) => words(piece.lyrics))).toEqual(
      words(lyrics),
    );
    for (const piece of pieces) {
      const spanned = piece.spans.map(([start, end]) =>
        piece.chords.slice(start, end),
      );
      expect(spanned).toEqual(lineChords(piece.chords));
    }
    expect(pieces.map((piece) => piece.cont)).toEqual(
      pieces.map((_, k) => k > 0),
    );
  });
  return wrapped.flat().length - wrapped.length;
}

describe("sheet layout", () => {
  it("turns lines into chord and lyric pairs, sections and plain lines", () => {
    expect(layoutSong("[Chorus]\nAm  C\nla la\n\n(G) x2")).toEqual([
      { type: "line", line: 0, kind: "section", text: "[Chorus]", spans: [] },
      {
        type: "pair",
        line: 1,
        pieces: [
          {
            chords: "Am  C",
            lyrics: "la la",
            offset: 0,
            spans: [
              [0, 2],
              [4, 5],
            ],
            cont: false,
          },
        ],
      },
      { type: "line", line: 3, kind: "empty", text: "", spans: [] },
      {
        type: "line",
        line: 4,
        kind: "chords",
        text: "(G) x2",
        spans: [[1, 2]],
      },
    ]);
  });

  it("expands tabs, trims line ends and transposes", () => {
    const [pair] = layoutSong("H7\tE  \r\nОй\tу полі ", { steps: 1 });
    expect(pair).toEqual({
      type: "pair",
      line: 0,
      pieces: [
        {
          chords: "C7      F",
          lyrics: "Ой      у полі",
          offset: 0,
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
      line: 0,
      pieces: [
        {
          chords: "C",
          lyrics: "One two",
          offset: 0,
          spans: [[0, 1]],
          cont: false,
        },
        {
          chords: "G       Am",
          lyrics: "three four",
          offset: 8,
          spans: [
            [0, 1],
            [8, 10],
          ],
          cont: true,
        },
        {
          chords: "",
          lyrics: "five six",
          offset: 19,
          spans: [],
          cont: true,
        },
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
      line: 0,
      pieces: [
        {
          chords: "Am7sus4",
          lyrics: "la",
          offset: 0,
          spans: [[0, 7]],
          cont: false,
        },
      ],
    });
  });

  it("tells the line and column each block and piece start at", () => {
    const song = "[Chorus]\nAm          C\nТихо в полі вітер грає";
    expect(layoutSong(song, { maxCols: 12 })).toMatchObject([
      { type: "line", line: 0 },
      {
        type: "pair",
        line: 1,
        pieces: [
          { chords: "Am", lyrics: "Тихо в полі", offset: 0 },
          { chords: "C", lyrics: "вітер грає", offset: 12 },
        ],
      },
    ]);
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

  it("treats a no-break space as a space", () => {
    const song = `C${NBSP.repeat(4)}G\none${NBSP}two${NBSP}three${NBSP}four`;
    const [pair] = layoutSong(song, { maxCols: 10 });
    expect(pair).toMatchObject({
      pieces: [
        { chords: "C    G", lyrics: "one two" },
        { chords: "", lyrics: "three four" },
      ],
    });
  });

  it("starts with the first piece that has something in it", () => {
    const [pair] = layoutSong("    Am\n    la la la la la la", { maxCols: 5 });
    expect(pair).toMatchObject({
      pieces: [
        { chords: "Am", lyrics: "la la", cont: false },
        { chords: "", lyrics: "la la", cont: true },
        { chords: "", lyrics: "la la", cont: true },
      ],
    });
  });

  it("leaves a chord above the spaces before a break in its piece", () => {
    expect(piecesOf("C   A\nabcd efgh", 6)).toMatchObject([
      { chords: "C   A", lyrics: "abcd" },
      { chords: "", lyrics: "efgh" },
    ]);
    const song = "     Am       Cmaj7 Dsus4\nagain   tonight slowly the";
    expect(piecesOf(song, 20)).toMatchObject([
      { chords: "     Am", lyrics: "again" },
      { chords: "      Cmaj7 Dsus4", lyrics: "tonight slowly the" },
    ]);
  });

  it("does not break at a space in the first third of the width", () => {
    const [pair] = layoutSong("C\nab cdefghijklmnop", { maxCols: 10 });
    expect(pair).toMatchObject({
      pieces: [
        { chords: "C", lyrics: "ab cdefghi" },
        { chords: "", lyrics: "jklmnop" },
      ],
    });
  });

  it("breaks past the end of the lyrics and just before a chord", () => {
    expect(piecesOf("C       G       Am      F\nla la la", 12)).toMatchObject([
      { chords: "C       G", lyrics: "la la la" },
      { chords: "Am      F", lyrics: "" },
    ]);
    expect(piecesOf("C    G\nabcde fgh", 5)).toMatchObject([
      { chords: "C", lyrics: "abcde" },
      { chords: "G", lyrics: " fgh" },
    ]);
  });

  it("rounds the width down to whole columns, at least one", () => {
    const song = "C   G\nab cd ef";
    const at = (maxCols: number) => layoutSong(song, { maxCols });
    expect(at(4.5)).toEqual(at(4));
    expect(at(0)).toEqual(at(1));
  });

  it.each([30, 40, 60])(
    "keeps every chord above the same letter at %i columns",
    (maxCols) => {
      expect(checkWrapping(longSong, maxCols)).toBeGreaterThan(0);
      checkWrapping(amazingGrace, maxCols);
    },
  );

  it("measures the longest line for fit to width", () => {
    const lengths = amazingGrace
      .split("\n")
      .map((line) => line.trimEnd().length);
    expect(longestLine(layoutSong(amazingGrace))).toBe(Math.max(...lengths));
    const plain = "A plain line that is longer than the rest";
    expect(longestLine(layoutSong(`${plain}\nC\nla`))).toBe(plain.length);
  });
});
