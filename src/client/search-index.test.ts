import { describe, expect, it } from "vitest";
import type { LocalSong } from "./db";
import { searchIndex } from "./search-index";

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
    const { search } = searchIndex();
    expect(paths(search(SONGS, "ранок"))).toEqual([MORNING.path]);
    expect(paths(search(SONGS, "newton"))).toEqual([GRACE.path]);
    expect(paths(search(SONGS, "ukr"))).toEqual([MORNING.path]);
    expect(paths(search(SONGS, "wretch"))).toEqual([GRACE.path]);
  });

  it("skips chord lines, section labels and the Key and Tags lines", () => {
    const { search } = searchIndex();
    const labelled = song("Song.txt", "Приспів:\nla la\n[Bridge]\nla\n");
    const songs = [...SONGS, labelled];
    expect(search(songs, "dm")).toEqual([]);
    expect(search(songs, "key")).toEqual([]);
    expect(search(songs, "tags")).toEqual([]);
    expect(search(songs, "приспів")).toEqual([]);
    expect(search(songs, "bridge")).toEqual([]);
  });

  it("finds unfinished words in any order, ignoring capitals and accents", () => {
    const { search } = searchIndex();
    expect(paths(search(SONGS, "SWEE amaz"))).toEqual([GRACE.path]);
    expect(paths(search(SONGS, "елка"))).toEqual([EVENING.path]);
    expect(paths(search(SONGS, "памятати"))).toEqual([EVENING.path]);
    expect(paths(search(SONGS, "Ґазд"))).toEqual([EVENING.path]);
  });

  it("forgives a small typo in a longer word", () => {
    const { search } = searchIndex();
    expect(paths(search(SONGS, "amazng"))).toEqual([GRACE.path]);
    expect(paths(search(SONGS, "вечір сходть"))).toEqual([EVENING.path]);
    // Shorter words would match too many others: тихо would find лихо.
    expect(search(SONGS, "тіхо")).toEqual([]);
    // One typo, also in a long word.
    const songs = [song("Song.txt", "Сонце приходить\n")];
    expect(paths(search(songs, "проходить"))).toEqual(["Song.txt"]);
    expect(search(songs, "переходить")).toEqual([]);
  });

  it("finds only the songs with every word", () => {
    const { search } = searchIndex();
    expect(paths(search(SONGS, "тихо"))?.toSorted()).toEqual([
      EVENING.path,
      MORNING.path,
    ]);
    expect(paths(search(SONGS, "тихо кава"))).toEqual([MORNING.path]);
  });

  it("ranks a title above an artist, and an artist above the lyrics", () => {
    const { search } = searchIndex();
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

  it("ranks a title found above many lyric words starting the same", () => {
    const { search } = searchIndex();
    const songs = [
      song("Ранок.txt", "la\n"),
      song("Other.txt", "рада радість рано рай раз ранок\n"),
    ];
    expect(paths(search(songs, "ра"))).toEqual(["Ранок.txt", "Other.txt"]);
  });

  it("ranks the songs found only through a typo last", () => {
    const { search } = searchIndex();
    const songs = [song("Sweat.txt", "la\n"), song("Song.txt", "so sweet\n")];
    expect(paths(search(songs, "sweet"))).toEqual(["Song.txt", "Sweat.txt"]);
  });

  it("gives the words found, and the lyric line with most of the words typed", () => {
    const { search } = searchIndex();
    const [hit] = search(SONGS, "amazing swe")!;
    expect(hit!.terms.toSorted()).toEqual(["amazing", "sweet"]);
    expect(hit!.line).toBe("Amazing grace! How sweet the sound");
    const songs = [song("Song.txt", "  one word\nthe two words, one\n")];
    expect(search(songs, "one two")![0]!.line).toBe("the two words, one");
    expect(search(songs, "word")![0]!.line).toBe("one word");
    const sweet = [
      song("Song.txt", "so sweet and sweeter\nAmazing, how sweet\n"),
    ];
    expect(search(sweet, "amazing swe")![0]!.line).toBe("Amazing, how sweet");
    // Two words typed with a typo need two words found through one.
    const typos = [
      song("Song.txt", "swear, sweet\nlovely day\nsweet and lovely\n"),
    ];
    expect(search(typos, "sweat lovly")![0]!.line).toBe("sweet and lovely");
    // And one word typed with a typo counts once, however many words it found in a line.
    const near = [song("Song.txt", "swear and sweet\namazing sweet\n")];
    expect(search(near, "amazing sweat")![0]!.line).toBe("amazing sweet");
    // A word typed found only in the name leaves the line to the others.
    const named = [song("Ранок.txt", "Сонця нема\nСонце сходить\n")];
    expect(search(named, "ранок сонце")![0]!.line).toBe("Сонце сходить");
    // A short word is never found through a typo: ніч takes no lyric word from ніж.
    const short = [song("Ніч.txt", "ніжний\nніж\n")];
    expect(search(short, "ніч ніж")![0]!.line).toBe("ніжний");
  });

  it("gives no lyric line when only the name matched", () => {
    const { search } = searchIndex();
    expect(search(SONGS, "newton")![0]!.line).toBeNull();
  });

  it("answers null when the text has no word to look for", () => {
    const { search } = searchIndex();
    expect(search(SONGS, "")).toBeNull();
    expect(search(SONGS, " - ! ")).toBeNull();
  });

  it("follows the songs as they change between searches", () => {
    const { search } = searchIndex();
    expect(paths(search(SONGS, "кава"))).toEqual([MORNING.path]);
    const edited = { ...MORNING, text: "Чай гріє руки\n", rev: 2 };
    const added = song("Нова.txt", "Кава зранку\n");
    const songs = [GRACE, edited, added];
    expect(paths(search(songs, "кава"))).toEqual([added.path]);
    expect(paths(search(songs, "вечір"))).toEqual([]);
    expect(search(songs, "чай")![0]!.song).toBe(edited);
  });

  it("gives the song as last passed, also when only its state changed", () => {
    const { search } = searchIndex();
    search(SONGS, "кава");
    const modified = { ...MORNING, state: "modified" as const };
    expect(search([modified], "кава")![0]!.song).toBe(modified);
  });

  it("indexes ahead, stopping once the time given has passed", () => {
    const { update, search } = searchIndex();
    expect(update(SONGS, performance.now() - 1)).toBe(false);
    expect(update(SONGS)).toBe(true);
    // Nothing is left to do, so the time does not matter.
    expect(update(SONGS, performance.now() - 1)).toBe(true);
    expect(paths(search(SONGS, "кава"))).toEqual([MORNING.path]);
  });

  it("indexes at least one song each time, so the slices always get through", () => {
    const { update } = searchIndex();
    const late = () => update(SONGS, -Infinity);
    expect([late(), late(), late()]).toEqual([false, false, true]);
  });
});
