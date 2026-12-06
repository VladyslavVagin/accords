export type Part = { text: string; chord?: true };
export type Token = { start: number; end: number; text: string; parts: Part[] };
export type LineInfo =
  | { kind: "chords"; tokens: Token[]; labelEnd?: number }
  | { kind: "section" | "text" | "empty" };

// H is the German and Slavic name for B, common in Ukrainian and Russian songbooks.
const CHORD =
  /^([A-H])([#b]?)((?:maj|min|m|M|dim|aug|sus|add|°|ø|\+|-|\d|[#b](?=\d)|\(|\))*)(?:\/([A-H])([#b]?))?$/;
const EXTRA =
  /^(?:[xх×*]\d+|\d+[xх×]|n\.?c\.?|[|:]+|\/+|[-–—~]+|\.+|…|%|\d+)$/i;
const SEPARATOR = /([-–—|,])/;
const SECTION =
  /^(?:\d+\s*[.)]?\s*)?(?:verse|chorus|pre-?chorus|bridge|intro|outro|solo|interlude|instrumental|refrain|coda|ending|куплет|приспів|припів|припев|вступ|вступление|програш|проигрыш|кода|бридж|соло|аутро|інтро|интро|кінцівка|концовка)(?:\s*\d+)?\s*[:.]?\s*(?:\(.*\))?$/iu;

export const isChord = (text: string) => CHORD.test(text);

const count = (text: string, char: string) => text.split(char).length - 1;

function tokenParts(token: string): Part[] | null {
  const before = /^[([{]*/.exec(token)![0];
  let core = token.slice(before.length);
  let after = /[)\]},.;:!?]*$/.exec(core)![0];
  core = core.slice(0, core.length - after.length);
  while (after.startsWith(")") && count(core, "(") > count(core, ")")) {
    core += ")";
    after = after.slice(1);
  }
  const parts: Part[] = before ? [{ text: before }] : [];
  if (EXTRA.test(core)) {
    parts.push({ text: core });
  } else if (isChord(core)) {
    parts.push({ text: core, chord: true });
  } else {
    for (const piece of core.split(SEPARATOR).filter(Boolean)) {
      if (SEPARATOR.test(piece)) parts.push({ text: piece });
      else if (isChord(piece)) parts.push({ text: piece, chord: true });
      else return null;
    }
  }
  if (after) parts.push({ text: after });
  return parts;
}

function chordTokens(words: Omit<Token, "parts">[]): Token[] | null {
  const tokens: Token[] = [];
  for (const word of words) {
    const parts = tokenParts(word.text);
    if (!parts) return null;
    tokens.push({ ...word, parts });
  }
  const hasChord = tokens.some((token) =>
    token.parts.some((part) => part.chord),
  );
  return hasChord ? tokens : null;
}

export function analyzeLine(line: string): LineInfo {
  const trimmed = line.trim();
  if (!trimmed) return { kind: "empty" };
  const words = [...line.matchAll(/\S+/g)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    text: match[0],
  }));
  const tokens = chordTokens(words);
  if (tokens) return { kind: "chords", tokens };

  const labelIndex = words.findIndex(
    (word, i) => i < 4 && word.text.endsWith(":"),
  );
  if (labelIndex >= 0 && labelIndex < words.length - 1) {
    const rest = chordTokens(words.slice(labelIndex + 1));
    if (rest) {
      const label = words
        .slice(0, labelIndex + 1)
        .map((word) => ({ ...word, parts: [{ text: word.text }] }));
      return {
        kind: "chords",
        tokens: [...label, ...rest],
        labelEnd: words[labelIndex]!.end,
      };
    }
  }

  const isSection =
    /^\[.*\]$/.test(trimmed) ||
    SECTION.test(trimmed) ||
    (words.length <= 3 && trimmed.endsWith(":"));
  return { kind: isSection ? "section" : "text" };
}

// The chord parts of a token, with their columns.
export function chordParts(token: Token) {
  let start = token.start;
  return token.parts.flatMap((part, index) => {
    const span = { index, start, end: start + part.text.length };
    start = span.end;
    return part.chord ? [span] : [];
  });
}

export function lineChords(line: string): string[] {
  const info = analyzeLine(line);
  if (info.kind !== "chords") return [];
  return info.tokens.flatMap((token) =>
    token.parts.filter((part) => part.chord).map((part) => part.text),
  );
}

export type Notation = { hMode: boolean; useFlats: boolean };

const SHARP_NAMES = "C C# D D# E F F# G G# A A# B".split(" ");
const FLAT_NAMES = "C Db D Eb E F Gb G Ab A Bb B".split(" ");
const STEP_OF: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
  H: 11,
};

export const splitLines = (text: string) =>
  text.replace(/\r\n?/g, "\n").split("\n");

// H notation: H is B and a bare B is B flat.
export function detectNotation(text: string): Notation {
  let hMode = false;
  let flats = 0;
  let sharps = 0;
  for (const chord of splitLines(text).flatMap(lineChords)) {
    const [, root, accidental, , bass, bassAccidental] = CHORD.exec(chord)!;
    if (root === "H" || bass === "H") hMode = true;
    for (const sign of [accidental, bassAccidental]) {
      if (sign === "b") flats++;
      if (sign === "#") sharps++;
    }
  }
  return { hMode, useFlats: flats > sharps };
}

// Read in one notation, written in another: the same one unless told.
export function transposeChord(
  chord: string,
  steps: number,
  notation: Notation,
  to = notation,
): string {
  const match = CHORD.exec(chord);
  if (!match || !steps) return chord;
  const [, root = "", accidental, quality = "", bass, bassAccidental] = match;
  const note = (name: string, sign: string | undefined) => {
    let step = name === "B" && notation.hMode && !sign ? 10 : STEP_OF[name]!;
    if (sign === "#") step++;
    if (sign === "b") step--;
    step = (((step + steps) % 12) + 12) % 12;
    if (to.hMode && step === 11) return "H";
    if (to.hMode && step === 10) return "B";
    return (to.useFlats ? FLAT_NAMES : SHARP_NAMES)[step];
  };
  const slash = bass ? `/${note(bass, bassAccidental)}` : "";
  return note(root, accidental) + quality + slash;
}

// Keys as they are usually written, so one key has one name in every song: Db but C#m.
const MAJOR_KEYS = "C Db D Eb E F F# G Ab A Bb B".split(" ");
const MINOR_KEYS = "C C# D Eb E F F# G G# A Bb B".split(" ");

// The key of a chord moved by the steps: its root, minor or not, whatever the notation of the
// song it comes from. Only a bare B needs the song read, to tell H notation's B flat.
export function keyName(chord: string, steps: number, song: string) {
  const match = CHORD.exec(chord);
  if (!match) return null;
  const [, root = "", accidental, quality = ""] = match;
  const flat = root === "B" && !accidental && detectNotation(song).hMode;
  let step = flat ? 10 : STEP_OF[root]!;
  if (accidental === "#") step++;
  if (accidental === "b") step--;
  step = (((step + steps) % 12) + 12) % 12;
  return /^m(?!aj)/.test(quality) ? `${MINOR_KEYS[step]}m` : MAJOR_KEYS[step]!;
}

export function transposeLine(
  line: string,
  steps: number,
  notation: Notation,
  to = notation,
): string {
  if (!steps) return line;
  const info = analyzeLine(line);
  if (info.kind !== "chords") return line;
  return buildLine(
    info.tokens.map((token) => ({
      start: token.start,
      text: token.parts
        .map((part) =>
          part.chord
            ? transposeChord(part.text, steps, notation, to)
            : part.text,
        )
        .join(""),
    })),
  );
}

// Each text at its column, or one space after the text before it when it needs the room.
export function buildLine(items: { start: number; text: string }[]): string {
  let out = "";
  for (const { start, text } of items) {
    out = out.padEnd(out ? Math.max(start, out.length + 1) : start) + text;
  }
  return out;
}

export function expandTabs(line: string): string {
  let out = "";
  for (const char of line) {
    out += char === "\t" ? " ".repeat(8 - (out.length % 8)) : char;
  }
  return out;
}

export function transposeText(
  text: string,
  steps: number,
  to?: Notation,
): string {
  if (!steps) return text;
  const notation = detectNotation(text);
  return splitLines(text)
    .map((line) => transposeLine(expandTabs(line), steps, notation, to))
    .join("\n");
}

export function firstChord(text: string): string | null {
  for (const line of splitLines(text)) {
    const [chord] = lineChords(line);
    if (chord) return chord;
  }
  return null;
}

export const lyrics = (text: string) =>
  splitLines(text)
    .filter((line) => analyzeLine(line).kind !== "chords")
    .join("\n");

// The words sung: no chord lines, and no section labels such as Приспів: or [Bridge].
export const sungLines = (text: string) =>
  splitLines(text).filter((line) => {
    const { kind } = analyzeLine(line);
    return kind !== "chords" && kind !== "section";
  });
