import {
  analyzeLine,
  buildLine,
  expandTabs,
  splitLines,
  type Token,
} from "./chords";

const tokensOf = (line: string): Token[] => {
  const info = analyzeLine(line);
  return info.kind === "chords" ? info.tokens : [];
};

function chordSpans(token: Token) {
  let start = token.start;
  return token.parts.flatMap((part, index) => {
    const span = { index, start, end: start + part.text.length };
    start = span.end;
    return part.chord ? [span] : [];
  });
}

function chordAt(tokens: Token[], column: number) {
  for (const token of tokens) {
    const span = chordSpans(token).find(
      ({ start, end }) => start <= column && column < end,
    );
    if (span) return { token, ...span };
  }
  return null;
}

function setChord(line: string, column: number, chord: string): string {
  const tokens = tokensOf(line);
  const hit = chordAt(tokens, column);
  if (!hit) {
    const items = [...tokens, { start: column, text: chord }];
    return buildLine(items.sort((a, b) => a.start - b.start));
  }
  const text = hit.token.parts
    .map((part, index) => (index === hit.index ? chord : part.text))
    .join("");
  return buildLine(
    tokens.map((token) =>
      token === hit.token ? { start: token.start, text } : token,
    ),
  );
}

function shiftChord(line: string, column: number, by: number): string {
  const tokens = tokensOf(line);
  const hit = chordAt(tokens, column);
  if (!hit) return line;
  const index = tokens.indexOf(hit.token);
  const start = hit.token.start + by;
  const before = tokens[index - 1];
  const after = tokens[index + 1];
  const fits =
    start >= 0 &&
    (!before || before.end < start) &&
    (!after || start + hit.token.text.length < after.start);
  if (!fits) return line;
  return buildLine(
    tokens.map((token) =>
      token === hit.token ? { start, text: token.text } : token,
    ),
  );
}

// A chord in a group like Am-G goes with the separator next to it.
function removeChord(line: string, column: number): string {
  const hit = chordAt(tokensOf(line), column);
  if (!hit) return line;
  const spans = chordSpans(hit.token);
  const k = spans.findIndex((span) => span.index === hit.index);
  const [from, to] =
    spans.length === 1
      ? [hit.token.start, hit.token.end]
      : k > 0
        ? [spans[k - 1]!.end, hit.end]
        : [hit.start, spans[1]!.start];
  return (
    line.slice(0, from) +
    " ".repeat(to - from) +
    line.slice(to)
  ).trimEnd();
}

function editChordLine(
  text: string,
  line: number,
  edit: (chords: string) => string,
): string {
  const lines = splitLines(text);
  const chords = expandTabs(lines[line] ?? "");
  const edited = edit(chords);
  if (edited === chords) return text;
  lines.splice(line, 1, ...(edited ? [edited] : []));
  return lines.join("\n");
}

export function putChord(
  text: string,
  line: number,
  column: number,
  chord: string,
): string {
  const lines = splitLines(text);
  const above = lines[line - 1];
  if (above !== undefined && analyzeLine(above).kind === "chords") {
    lines[line - 1] = setChord(expandTabs(above), column, chord);
  } else {
    lines.splice(line, 0, " ".repeat(column) + chord);
  }
  return lines.join("\n");
}

export const replaceChord = (
  text: string,
  line: number,
  column: number,
  chord: string,
) =>
  editChordLine(text, line, (chords) =>
    chordAt(tokensOf(chords), column)
      ? setChord(chords, column, chord)
      : chords,
  );

export const moveChord = (
  text: string,
  line: number,
  column: number,
  by: number,
) => editChordLine(text, line, (chords) => shiftChord(chords, column, by));

export const deleteChord = (text: string, line: number, column: number) =>
  editChordLine(text, line, (chords) => removeChord(chords, column));
