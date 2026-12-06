import type { LocalSong } from "@/client/db";

// Invented songs shaped like the real ones, as measured on them: 31 lyric lines with the
// chorus sung three times, a chord line over every second one, about 100 different words a
// song and some 20,000 in all.
let seed = 7;
const random = (n: number) => {
  seed = (seed * 16807) % 2147483647;
  return Math.floor((seed / 2147483647) * n);
};
const SYLLABLES =
  "ра но ти хо ве чір ко ли на ста ми ро да ле ні жу пе сто вал гра love sky rain night home ing er".split(
    " ",
  );
export const VOCABULARY = Array.from({ length: 40000 }, () =>
  Array.from(
    { length: 2 + random(3) },
    () => SYLLABLES[random(SYLLABLES.length)],
  ).join(""),
);
// Some words are much more frequent than others, as in real lyrics.
const word = () =>
  VOCABULARY[Math.floor(VOCABULARY.length * (random(1e9) / 1e9) ** 2)]!;
const line = (count: number) => Array.from({ length: count }, word).join(" ");
const lyric = () => line(3 + random(5));
const TAGS = ["english", "ukrainian", "russian", "christmas", "old", "new"];

export const songs: LocalSong[] = Array.from({ length: 1000 }, (_, i) => {
  const verse = () => Array.from({ length: 5 }, lyric);
  const chorus = ["Приспів:", ...verse()];
  const sung = [verse(), chorus, verse(), chorus, verse(), chorus, [lyric()]];
  const lines = sung
    .flat()
    .flatMap((text, n) =>
      n % 2 ? [text] : ["Am      C       G     Em", text],
    );
  return {
    path: `Artist ${random(120)} - ${line(2)} ${i}.txt`,
    text: `Tags: ${TAGS[random(6)]}, ${TAGS[random(6)]}\n\n${lines.join("\n")}\n`,
    baseSha: "sha",
    state: "synced",
    rev: 1,
    updatedAt: 0,
  };
});

// Few samples, so the whole check stays within seconds.
export const QUICK = {
  iterations: 5,
  time: 0,
  warmupIterations: 1,
  warmupTime: 0,
};
