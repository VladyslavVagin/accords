import { expect, test } from "vitest";
import type { LocalSong } from "./db";
import { songSearch } from "./search-index";

// Invented songs about the size of the real ones: some 30 lyric lines under chord lines.
let seed = 7;
const random = (n: number) => {
  seed = (seed * 16807) % 2147483647;
  return Math.floor((seed / 2147483647) * n);
};
const SYLLABLES =
  "ра но ти хо ве чір ко ли на ста ми ро да ле ні love sky rain night home ing er".split(
    " ",
  );
const VOCABULARY = Array.from({ length: 3000 }, () =>
  Array.from(
    { length: 1 + random(3) },
    () => SYLLABLES[random(SYLLABLES.length)],
  ).join(""),
);
// Some words are much more frequent than others, as in real lyrics.
const word = () =>
  VOCABULARY[Math.floor(VOCABULARY.length * (random(1000) / 1000) ** 3)]!;
const line = (count: number) => Array.from({ length: count }, word).join(" ");
const TAGS = ["english", "ukrainian", "russian", "christmas", "old", "new"];

const songs: LocalSong[] = Array.from({ length: 1000 }, (_, i) => {
  const verse = Array.from({ length: 32 }, (_, n) =>
    n % 2 ? line(4 + random(4)) : "Am      C       G     Em",
  );
  return {
    path: `Artist ${random(120)} - ${line(2)} ${i}.txt`,
    text: `Tags: ${TAGS[random(6)]}, ${TAGS[random(6)]}\n\n${verse.join("\n")}\n`,
    baseSha: "sha",
    state: "synced",
    rev: 1,
    updatedAt: 0,
  };
});

// Few samples, so the whole check stays within seconds.
const QUICK = { iterations: 5, time: 0, warmupIterations: 1, warmupTime: 0 };

test("builds the index of 1,000 songs within 300 ms", async ({ bench }) => {
  const build = await bench("build the index", () => {
    songSearch()(songs, "zzz");
  }).run(QUICK);
  expect(build.latency.mean).toBeLessThan(300);
});

test("searches 1,000 songs within 50 ms", async ({ bench }) => {
  const search = songSearch();
  search(songs, "zzz");
  for (const text of ["р", "ра", "рано", "ранок тихо", "nigt", "lovenigth"]) {
    const found = await bench(`search "${text}"`, () => {
      search(songs, text);
    }).run(QUICK);
    expect(found.latency.mean).toBeLessThan(50);
  }
});
