import { expect, test } from "vitest";
import type { LocalSong } from "./db";
import { searchIndex } from "./search-index";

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
const VOCABULARY = Array.from({ length: 40000 }, () =>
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

const songs: LocalSong[] = Array.from({ length: 1000 }, (_, i) => {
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
const QUICK = { iterations: 5, time: 0, warmupIterations: 1, warmupTime: 0 };

// About 400 ms on a desktop; the app builds it ahead in slices, so a tap never waits for it.
// This only guards against it growing.
test("builds the index of 1,000 songs within 600 ms", async ({ bench }) => {
  const build = await bench("build the index", () => {
    searchIndex().update(songs);
  }).run(QUICK);
  expect(build.latency.mean).toBeLessThan(600);
});

// A frequent long word with one letter wrong.
const long = VOCABULARY.find((word) => word.length >= 8)!;
const typo = `${long.slice(0, 3)}ъ${long.slice(4)}`;

// Short words found in almost every song are the slowest: typing a phrase such as "ой у лу"
// goes through them.
test("searches 1,000 songs within 50 ms", async ({ bench }) => {
  const { update, search } = searchIndex();
  update(songs);
  expect(search(songs, typo)!.length).toBeGreaterThan(0);
  const texts = ["р", "ра", "рано", "ранок тихо", "ра но", "ра но ти хо", typo];
  for (const text of texts) {
    const found = await bench(`search "${text}"`, () => {
      search(songs, text);
    }).run(QUICK);
    expect(found.latency.mean).toBeLessThan(50);
  }
});
