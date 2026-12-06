import { expect, test } from "vitest";
import { QUICK, songs, VOCABULARY } from "../../tests/bench-songs";
import { searchIndex } from "./search-index";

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
