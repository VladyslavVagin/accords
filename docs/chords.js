// Chord-sheet helpers: recognise chord lines (chords written on the line above
// the lyrics), transpose them, and lay a song out for a narrow phone screen.
// Pure functions with no DOM access, so Node can unit-test them.

const SHARPS = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };

// Root, accidental, quality/extensions, optional slash bass.
// H is the German/Slavic name for B, common in Ukrainian and Russian songbooks.
export const CHORD_RE =
  /^([A-H])([#b]?)((?:maj|min|m|M|dim|aug|sus|add|°|ø|\+|-|\d|[#b](?=\d)|\(|\))*)(?:\/([A-H])([#b]?))?$/;

// Tokens allowed on a chord line that are not chords: repeats (x2, х2, 2x),
// bar lines, N.C., dashes, dots.
const EXTRA_RE =
  /^(?:[xх×*]\d+|\d+[xх×]|n\.?c\.?|[|:]+|\/+|[-–—~]+|\.+|…|%|\d+)$/i;
const SEPARATOR_RE = /^[-–—|,]$/;

const SECTION_RE =
  /^(?:\d+\s*[.)]?\s*)?(?:verse|chorus|pre-?chorus|bridge|intro|outro|solo|interlude|instrumental|refrain|coda|ending|куплет|приспів|припів|припев|вступ|вступление|програш|проигрыш|кода|бридж|соло|аутро|інтро|интро|кінцівка|концовка)(?:\s*\d+)?\s*[:.]?\s*(?:\(.*\))?$/iu;

export const isChord = (s) => CHORD_RE.test(s);

export function normalizeText(text) {
  return text.replace(/\r\n?/g, "\n").replace(/ /g, " ");
}

export function expandTabs(line, size = 8) {
  if (!line.includes("\t")) return line;
  let out = "";
  for (const ch of line)
    out += ch === "\t" ? " ".repeat(size - (out.length % size)) : ch;
  return out;
}

// "(Am)" -> ["(", "Am", ")"], "Cm(maj7)," -> ["", "Cm(maj7)", ","]
function splitAffixes(token) {
  const pre = token.match(/^[([{]*/)[0];
  let core = token.slice(pre.length);
  let post = core.match(/[)\]},.;:!?]*$/)[0];
  core = core.slice(0, core.length - post.length);
  const count = (s, ch) => s.split(ch).length - 1;
  while (post.startsWith(")") && count(core, "(") > count(core, ")")) {
    core += ")";
    post = post.slice(1);
  }
  return [pre, core, post];
}

// Split one whitespace-separated token into parts; null if it is not chord-like.
function tokenParts(text) {
  const [pre, core, post] = splitAffixes(text);
  const parts = [];
  if (pre) parts.push({ text: pre });
  if (!core || EXTRA_RE.test(core)) {
    if (core) parts.push({ text: core });
  } else if (CHORD_RE.test(core)) {
    parts.push({ text: core, chord: true });
  } else {
    // Chords glued with separators: Am-Dm-E, Am|C|G, Am,Dm
    for (const piece of core.split(/([-–—|,])/).filter(Boolean)) {
      if (SEPARATOR_RE.test(piece)) parts.push({ text: piece });
      else if (CHORD_RE.test(piece)) parts.push({ text: piece, chord: true });
      else return null;
    }
  }
  if (post) parts.push({ text: post });
  return parts;
}

function chordTokens(tokens, from) {
  const out = [];
  let chords = 0;
  for (let i = from; i < tokens.length; i++) {
    const parts = tokenParts(tokens[i].text);
    if (!parts) return null;
    chords += parts.filter((p) => p.chord).length;
    out.push({ ...tokens[i], parts });
  }
  return chords ? out : null;
}

/**
 * Classify a line: 'empty' | 'chords' | 'section' | 'text'.
 * Chord lines get tokens [{start, end, text, parts: [{text, chord?}]}].
 */
export function analyzeLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return { kind: "empty", tokens: [] };
  const tokens = [];
  for (const m of line.matchAll(/\S+/g)) {
    tokens.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  const chords = chordTokens(tokens, 0);
  if (chords) return { kind: "chords", tokens: chords };

  // A short label before the chords: "Intro: Am C G", "Приспів (x2): Am Dm"
  const labelEnd = tokens.findIndex((t, i) => i < 4 && t.text.endsWith(":"));
  if (labelEnd >= 0 && labelEnd < tokens.length - 1) {
    const rest = chordTokens(tokens, labelEnd + 1);
    if (rest) {
      const label = tokens
        .slice(0, labelEnd + 1)
        .map((t) => ({ ...t, parts: [{ text: t.text }] }));
      return { kind: "chords", tokens: [...label, ...rest] };
    }
  }

  if (
    /^\[.*\]$/.test(trimmed) ||
    SECTION_RE.test(trimmed) ||
    (tokens.length <= 3 && trimmed.endsWith(":"))
  ) {
    return { kind: "section", tokens };
  }
  return { kind: "text", tokens };
}

function chordsOf(info) {
  const out = [];
  for (const t of info.tokens)
    for (const p of t.parts) if (p.chord) out.push(p.text);
  return out;
}

/**
 * How the song spells its chords, so transposed chords keep the same style:
 * hMode - uses H for B (then a bare B means B flat), useFlats - prefers Eb over D#.
 */
export function detectNotation(text) {
  let hMode = false;
  let flats = 0;
  let sharps = 0;
  for (const line of normalizeText(text).split("\n")) {
    const info = analyzeLine(line);
    if (info.kind !== "chords") continue;
    for (const chord of chordsOf(info)) {
      const m = CHORD_RE.exec(chord);
      if (m[1] === "H" || m[4] === "H") hMode = true;
      for (const acc of [m[2], m[5]]) {
        if (acc === "b") flats++;
        else if (acc === "#") sharps++;
      }
    }
  }
  return { hMode, useFlats: flats > sharps };
}

export function transposeChord(
  chord,
  steps,
  { hMode = false, useFlats = false } = {},
) {
  const m = CHORD_RE.exec(chord);
  if (!m || !steps) return chord;
  const note = (root, acc) => {
    let i = root === "B" && hMode && !acc ? 10 : BASE[root];
    if (acc === "#") i += 1;
    else if (acc === "b") i -= 1;
    i = (((i + steps) % 12) + 12) % 12;
    if (hMode && i === 11) return "H";
    if (hMode && i === 10) return "B";
    return (useFlats ? FLATS : SHARPS)[i];
  };
  return note(m[1], m[2]) + m[3] + (m[4] ? "/" + note(m[4], m[5]) : "");
}

// Transpose the chords of one line, keeping each chord above the same column.
export function transposeLine(line, steps, notation) {
  if (!steps) return line;
  const info = analyzeLine(line);
  if (info.kind !== "chords") return line;
  let out = "";
  for (const t of info.tokens) {
    const text = t.parts
      .map((p) => (p.chord ? transposeChord(p.text, steps, notation) : p.text))
      .join("");
    const col = out.length === 0 ? t.start : Math.max(t.start, out.length + 1);
    out = out.padEnd(col, " ") + text;
  }
  return out;
}

export function transposeText(text, steps) {
  if (!steps) return text;
  const notation = detectNotation(text);
  return normalizeText(text)
    .split("\n")
    .map((l) => transposeLine(expandTabs(l), steps, notation))
    .join("\n");
}

export function firstChord(text) {
  for (const line of normalizeText(text).split("\n")) {
    const info = analyzeLine(line);
    if (info.kind === "chords") return chordsOf(info)[0];
  }
  return null;
}

function spansOf(info) {
  const chordSpans = [];
  const tokenSpans = [];
  for (const t of info.tokens) {
    tokenSpans.push([t.start, t.end]);
    let pos = t.start;
    for (const p of t.parts) {
      if (p.chord) chordSpans.push([pos, pos + p.text.length]);
      pos += p.text.length;
    }
  }
  return { chordSpans, tokenSpans };
}

// Pick a column to break a chord+lyrics pair at: never inside a chord, and at a
// space in the lyrics when one is close enough to the edge.
function findBreak(lyrics, tokenSpans, abs, maxCols) {
  const splitsToken = (b) =>
    tokenSpans.some(([s, e]) => s - abs < b && b < e - abs);
  const minGood = Math.ceil(maxCols / 3);
  for (let b = maxCols; b >= minGood; b--) {
    if (splitsToken(b)) continue;
    if (b >= lyrics.length || lyrics[b] === " " || lyrics[b - 1] === " ")
      return b;
  }
  for (let b = maxCols; b > 0; b--) if (!splitsToken(b)) return b;
  return maxCols;
}

/**
 * Wrap a chord line and its lyric line together, so chords stay above the right
 * syllables on a narrow screen. Returns pieces [{chords, lyrics, spans, cont}].
 */
export function wrapPair(chords, lyrics, chordSpans, tokenSpans, maxCols) {
  const pieces = [];
  const lead = (s) => (s.trim() ? s.length - s.trimStart().length : Infinity);
  const cut = (cs, ls, at) => ({
    chords: cs.replace(/\s+$/, ""),
    lyrics: ls.replace(/\s+$/, ""),
    spans: chordSpans
      .filter(([s, e]) => s >= at && e <= at + cs.length)
      .map(([s, e]) => [s - at, e - at]),
    cont: at > 0,
  });
  let c = chords;
  let l = lyrics;
  let abs = 0;
  for (;;) {
    if (Math.max(c.length, l.length) <= maxCols) {
      pieces.push(cut(c, l, abs));
      break;
    }
    const b = findBreak(l, tokenSpans, abs, maxCols);
    pieces.push(cut(c.slice(0, b), l.slice(0, b), abs));
    const cr = c.slice(b);
    const lr = l.slice(b);
    const k = Math.min(lead(cr), lead(lr));
    if (k === Infinity) break;
    c = cr.slice(k);
    l = lr.slice(k);
    abs += b + k;
  }
  return pieces;
}

/**
 * Lay a song out for display.
 * Returns blocks:
 *   {type: 'pair', pieces: [{chords, lyrics, spans, cont}]}  chord line + its lyric line
 *   {type: 'line', kind, text, spans}                          any other line
 */
export function layoutSong(text, { steps = 0, maxCols = Infinity } = {}) {
  const notation = detectNotation(text);
  const lines = normalizeText(text)
    .split("\n")
    .map((l) =>
      transposeLine(expandTabs(l), steps, notation).replace(/\s+$/, ""),
    );
  const infos = lines.map(analyzeLine);
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const info = infos[i];
    if (info.kind === "chords" && infos[i + 1]?.kind === "text") {
      const { chordSpans, tokenSpans } = spansOf(info);
      blocks.push({
        type: "pair",
        pieces: wrapPair(
          lines[i],
          lines[i + 1],
          chordSpans,
          tokenSpans,
          maxCols,
        ),
      });
      i++;
    } else {
      const spans = info.kind === "chords" ? spansOf(info).chordSpans : [];
      blocks.push({ type: "line", kind: info.kind, text: lines[i], spans });
    }
  }
  return blocks;
}

export function longestLine(blocks) {
  let max = 0;
  for (const b of blocks) {
    if (b.type === "line") max = Math.max(max, b.text.length);
    else
      for (const p of b.pieces)
        max = Math.max(max, p.chords.length, p.lyrics.length);
  }
  return max;
}
