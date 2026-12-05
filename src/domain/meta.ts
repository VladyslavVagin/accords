import { isChord } from "./chords";

export type Meta = { tags: string[]; key: string | null; capo: number | null };
export type SongParts = { meta: Meta; body: string };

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
