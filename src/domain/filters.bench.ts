import { expect, test } from "vitest";
import { QUICK, songs } from "../../tests/bench-songs";
import { songFacts } from "./filters";

// One song in twenty has no chords, the slowest to find a key in; one in seven has a Key line;
// one in ten is played in another key.
const texts = songs.map((song, i) => {
  if (i % 20 === 0) return song.text.replace(/^Am .*\n/gm, "");
  return i % 7 === 0 ? `Key: Am\n${song.text}` : song.text;
});

// About 10 ms on a desktop. The library keeps them, and reads again only a song changed.
test("reads the facts of 1,000 songs within 50 ms", async ({ bench }) => {
  const read = await bench("read the facts", () => {
    songs.forEach((song, i) => songFacts(song.path, texts[i]!, i % 10 ? 0 : 2));
  }).run(QUICK);
  expect(read.latency.mean).toBeLessThan(50);
});
