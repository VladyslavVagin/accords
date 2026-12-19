import {
  detectNotation,
  firstChord,
  isChord,
  keyName,
  transposeChord,
  transposeText,
} from "./chords";

export type Meta = { tags: string[]; key: string | null; capo: number | null };
export type SongParts = { meta: Meta; body: string };

const STEPS = [...Array(12).keys()];

const INFO =
  /^(tags|теги|key|тональність|capo|капо):[ \t]*(.*?)[ \t]*(?:\r?\n|$)/iu;
const FIELD: Record<string, keyof Meta> = {
  tags: "tags",
  теги: "tags",
  key: "key",
  тональність: "key",
  capo: "capo",
  капо: "capo",
};

export function readMeta(text: string): SongParts {
  const meta: Meta = { tags: [], key: null, capo: null };
  let body = text;
  for (let match = INFO.exec(body); match; match = INFO.exec(body)) {
    const [line, name = "", value = ""] = match;
    const field = FIELD[name.toLowerCase()];
    if (field === "tags") {
      meta.tags.push(
        ...value
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      );
    } else if (field === "key" && isChord(value)) {
      meta.key = value;
    } else if (field === "capo" && /^\d+$/.test(value)) {
      meta.capo = Number(value);
    } else {
      break;
    }
    body = body.slice(line.length);
  }
  return { meta, body };
}

export function writeMeta({ meta, body }: SongParts): string {
  const lines = [
    meta.tags.length ? `Tags: ${meta.tags.join(", ")}\n` : "",
    meta.key ? `Key: ${meta.key}\n` : "",
    meta.capo ? `Capo: ${meta.capo}\n` : "",
  ];
  return lines.join("") + body;
}

// The key the song is played in: its Key line, or else its first chord, moved by the steps.
// Reading the notation takes the whole song, so only a moved key does.
export function playedKey(text: string, steps: number): string | null {
  const { meta, body } = readMeta(text);
  const key = meta.key ?? firstChord(body);
  return key && steps ? transposeChord(key, steps, detectNotation(body)) : key;
}

// A key chosen is named as keyName names it, so it reads the same whatever the song's notation.
export function nextKey(
  text: string,
  chosen: string | null,
  step: number,
): string | null {
  if (chosen) return keyName(chosen, step, "");
  const key = playedKey(text, 0);
  return key && keyName(key, step, readMeta(text).body);
}

// None when the song has no key, or one that is not moved to the key chosen (minor for major).
export function stepsTo(text: string, chosen: string): number {
  const key = playedKey(text, 0);
  const body = readMeta(text).body;
  const steps = STEPS.findIndex(
    (step) => key && keyName(key, step, body) === chosen,
  );
  return Math.max(steps, 0);
}

// In H notation a bare B is B flat. With no H left the saved file would read it as B,
// so then it is written in the other notation.
export function transposeSong(text: string, steps: number): string {
  const { meta, body } = readMeta(text);
  const from = detectNotation(body);
  const keepsH = detectNotation(transposeText(body, steps)).hMode;
  const to = keepsH ? from : { ...from, hMode: false };
  const key = meta.key && transposeChord(meta.key, steps, from, to);
  return writeMeta({
    meta: { ...meta, key },
    body: transposeText(body, steps, to),
  });
}

export function withTags(text: string, typed: string): string {
  const { meta, body } = readMeta(text);
  const tags = typed.split(",").map((tag) => tag.trim());
  return writeMeta({
    meta: { ...meta, tags: [...new Set(tags)].filter(Boolean) },
    body,
  });
}

export function withCapo(text: string, capo: number | null): string {
  const { meta, body } = readMeta(text);
  return writeMeta({ meta: { ...meta, capo }, body });
}
