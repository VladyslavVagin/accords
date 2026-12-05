import {
  analyzeLine,
  detectNotation,
  expandTabs,
  splitLines,
  transposeLine,
  type LineInfo,
} from "./chords";

export type Span = [start: number, end: number];
export type Piece = {
  chords: string;
  lyrics: string;
  spans: Span[];
  cont: boolean;
};
export type Block =
  | { type: "pair"; pieces: Piece[] }
  | { type: "line"; kind: LineInfo["kind"]; text: string; spans: Span[] };

function spansOf(info: LineInfo) {
  const chordSpans: Span[] = [];
  const tokenSpans: Span[] = [];
  if (info.kind !== "chords") return { chordSpans, tokenSpans };
  for (const token of info.tokens) {
    tokenSpans.push([token.start, token.end]);
    let at = token.start;
    for (const part of token.parts) {
      if (part.chord) chordSpans.push([at, at + part.text.length]);
      at += part.text.length;
    }
  }
  return { chordSpans, tokenSpans };
}

// Prefer a space in the lyrics in the last two thirds of the width; never cut a chord.
// Chords above the spaces before the break go down with the next word.
function findBreak(
  lyrics: string,
  tokens: Span[],
  offset: number,
  maxCols: number,
): number {
  const tokenAt = (column: number) =>
    tokens.find(
      ([start, end]) => start - offset < column && column < end - offset,
    );
  for (let column = maxCols; column >= Math.ceil(maxCols / 3); column--) {
    const atSpace =
      column >= lyrics.length ||
      lyrics[column] === " " ||
      lyrics[column - 1] === " ";
    if (!atSpace || tokenAt(column)) continue;
    let gap = column;
    while (lyrics[gap - 1] === " ") gap--;
    const hanging = tokens
      .map(([start]) => start - offset)
      .filter((start) => start > 0 && start >= gap && start < column);
    return hanging.length ? Math.min(...hanging) : column;
  }
  for (let column = maxCols; column > 0; column--) {
    if (!tokenAt(column)) return column;
  }
  return tokenAt(maxCols)![1] - offset;
}

const indent = (text: string) =>
  text.trim() ? text.length - text.trimStart().length : Infinity;

function wrapPair(
  chords: string,
  lyrics: string,
  info: LineInfo,
  maxCols: number,
): Piece[] {
  const { chordSpans, tokenSpans } = spansOf(info);
  const pieces: Piece[] = [];
  const piece = (chordText: string, lyricText: string, at: number): Piece => ({
    chords: chordText.trimEnd(),
    lyrics: lyricText.trimEnd(),
    spans: chordSpans
      .filter(([start, end]) => start >= at && end <= at + chordText.length)
      .map(([start, end]): Span => [start - at, end - at]),
    cont: pieces.length > 0,
  });
  let offset = 0;
  while (Math.max(chords.length, lyrics.length) > maxCols) {
    const column = findBreak(lyrics, tokenSpans, offset, maxCols);
    const head = piece(
      chords.slice(0, column),
      lyrics.slice(0, column),
      offset,
    );
    if (head.chords || head.lyrics) pieces.push(head);
    const skip = Math.min(
      indent(chords.slice(column)),
      indent(lyrics.slice(column)),
    );
    if (skip === Infinity) return pieces;
    chords = chords.slice(column + skip);
    lyrics = lyrics.slice(column + skip);
    offset += column + skip;
  }
  return [...pieces, piece(chords, lyrics, offset)];
}

export function layoutSong(
  text: string,
  { steps = 0, maxCols = Infinity }: { steps?: number; maxCols?: number } = {},
): Block[] {
  const notation = detectNotation(text);
  const width = Math.max(1, Math.floor(maxCols));
  const lines = splitLines(text.replace(/\xa0/g, " ")).map((line) =>
    transposeLine(expandTabs(line), steps, notation).trimEnd(),
  );
  const infos = lines.map(analyzeLine);
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const info = infos[i]!;
    if (info.kind === "chords" && infos[i + 1]?.kind === "text") {
      blocks.push({
        type: "pair",
        pieces: wrapPair(lines[i]!, lines[i + 1]!, info, width),
      });
      i++;
    } else {
      const spans = spansOf(info).chordSpans;
      blocks.push({ type: "line", kind: info.kind, text: lines[i]!, spans });
    }
  }
  return blocks;
}

export const longestLine = (blocks: Block[]) =>
  Math.max(
    0,
    ...blocks.flatMap((block) =>
      block.type === "line"
        ? [block.text.length]
        : block.pieces.flatMap((piece) => [
            piece.chords.length,
            piece.lyrics.length,
          ]),
    ),
  );
