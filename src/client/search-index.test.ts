import { describe, expect, it } from "vitest";
import type { LocalSong } from "./db";
import { songSearch } from "./search-index";

const song = (path: string, text: string): LocalSong => ({
  path,
  text,
  baseSha: "sha",
  state: "synced",
  rev: 1,
  updatedAt: 0,
});

const GRACE = song(
  "John Newton - Amazing Grace.txt",
  "Tags: english, old\nKey: G\n\nG          G7\nAmazing grace! How sweet the sound\nG       D\nThat saved a wretch like me!\n",
);
const MORNING = song(
  "Тестовий гурт - Ранок.txt",
  "Tags: Ukrainian\n\nAm      C\nРанок тихо стука у вікно,\nG        Am\nКава гріє руки, як давно.\n",
);
const EVENING = song(
  "old/Тестова група - Вечір.txt",
  "Dm\nВечір тихо сходить на поля,\nЇжак ґаздує, є що пам'ятати.\nЁлка в лісі\n",
);
const SONGS = [GRACE, MORNING, EVENING];

const paths = (hits: { song: LocalSong }[] | null) =>
  hits?.map((hit) => hit.song.path);

describe("song search", () => {
  it("finds songs by title, artist, tags and lyrics", () => {
    const search = songSearch();
    expect(paths(search(SONGS, "ранок"))).toEqual([MORNING.path]);
    expect(paths(search(SONGS, "newton"))).toEqual([GRACE.path]);
    expect(paths(search(SONGS, "ukr"))).toEqual([MORNING.path]);
    expect(paths(search(SONGS, "wretch"))).toEqual([GRACE.path]);
  });

  it("skips chord lines and the Key and Tags lines", () => {
    const search = songSearch();
    expect(search(SONGS, "dm")).toEqual([]);
    expect(search(SONGS, "key")).toEqual([]);
    expect(search(SONGS, "tags")).toEqual([]);
  });

  it("finds unfinished words in any order, ignoring capitals and accents", () => {
    const search = songSearch();
    expect(paths(search(SONGS, "SWEE amaz"))).toEqual([GRACE.path]);
    expect(paths(search(SONGS, "елка"))).toEqual([EVENING.path]);
    expect(paths(search(SONGS, "памятати"))).toEqual([EVENING.path]);
    expect(paths(search(SONGS, "Ґазд"))).toEqual([EVENING.path]);
  });

  it("forgives a small typo in a longer word", () => {
    const search = songSearch();
    expect(paths(search(SONGS, "amazng"))).toEqual([GRACE.path]);
    expect(paths(search(SONGS, "вечір тіхо"))).toEqual([EVENING.path]);
    // Shorter words would match too many others.
    expect(search(SONGS, "hiw")).toEqual([]);
  });

  it("finds only the songs with every word", () => {
    const search = songSearch();
    expect(paths(search(SONGS, "тихо"))?.toSorted()).toEqual([
      EVENING.path,
      MORNING.path,
    ]);
    expect(paths(search(SONGS, "тихо кава"))).toEqual([MORNING.path]);
  });

  it("ranks a title above an artist, and an artist above the lyrics", () => {
    const search = songSearch();
    const songs = [
      song("Lyrics.txt", "River\n"),
      song("The River Band Of Old - Song.txt", "Nothing here\n"),
      song("A Song About The River.txt", "Nothing here\n"),
    ];
    // Also when the lyrics are shorter than the name.
    expect(paths(search(songs, "river"))).toEqual([
      "A Song About The River.txt",
      "The River Band Of Old - Song.txt",
      "Lyrics.txt",
    ]);
  });

  it("gives the words found, and the lyric line with most of them", () => {
    const search = songSearch();
    const [hit] = search(SONGS, "amazing swe")!;
    expect(hit!.terms.toSorted()).toEqual(["amazing", "sweet"]);
    expect(hit!.line).toBe("Amazing grace! How sweet the sound");
    const songs = [song("Song.txt", "  one word\nthe two words, one\n")];
    expect(search(songs, "one two")![0]!.line).toBe("the two words, one");
    expect(search(songs, "word")![0]!.line).toBe("one word");
  });

  it("gives no lyric line when only the name matched", () => {
    const search = songSearch();
    expect(search(SONGS, "newton")![0]!.line).toBeNull();
  });

  it("answers null when the text has no word to look for", () => {
    const search = songSearch();
    expect(search(SONGS, "")).toBeNull();
    expect(search(SONGS, " - ! ")).toBeNull();
  });

  it("follows the songs as they change between searches", () => {
    const search = songSearch();
    expect(paths(search(SONGS, "кава"))).toEqual([MORNING.path]);
    const edited = { ...MORNING, text: "Чай гріє руки\n", rev: 2 };
    const added = song("Нова.txt", "Кава зранку\n");
    const songs = [GRACE, edited, added];
    expect(paths(search(songs, "кава"))).toEqual([added.path]);
    expect(paths(search(songs, "вечір"))).toEqual([]);
    expect(search(songs, "чай")![0]!.song).toBe(edited);
  });

  it("gives the song as last passed, also when only its state changed", () => {
    const search = songSearch();
    search(SONGS, "кава");
    const modified = { ...MORNING, state: "modified" as const };
    expect(search([modified], "кава")![0]!.song).toBe(modified);
  });
});
