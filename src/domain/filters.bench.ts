import { expect, test } from "vitest";
import { QUICK, songs } from "../../tests/bench-songs";
import { songFacts } from "./filters";

// About 20 ms on a desktop, with one song in ten played in another key. The library reads
// them again when the list or a song's settings change.
test("reads the facts of 1,000 songs within 50 ms", async ({ bench }) => {
  const read = await bench("read the facts", () => {
    songs.forEach((song, i) => songFacts(song.path, song.text, i % 10 ? 0 : 2));
  }).run(QUICK);
  expect(read.latency.mean).toBeLessThan(50);
});
