import { describe, expect, it } from "vitest";
import { arrange } from "./library";

const songs = [
  "Тестовий гурт - Ранок.txt",
  "John Newton - Amazing Grace.txt",
  "old/Тестова група - Вечір.txt",
  "Ballad.txt",
  "Unknown - 1999.txt",
  "Anna - Again.txt",
].map((path) => ({ path }));

const titles = (groups: ReturnType<typeof arrange>) =>
  groups.map(({ label, songs }) => [label, songs.map((song) => song.title)]);

describe("arrange", () => {
  it("groups by the first letter of the title, A–Z then Cyrillic, other signs last", () => {
    expect(titles(arrange(songs, "title", []))).toEqual([
      ["A", ["Again", "Amazing Grace"]],
      ["B", ["Ballad"]],
      ["В", ["Вечір"]],
      ["Р", ["Ранок"]],
      ["#", ["1999"]],
    ]);
  });

  it("groups by artist, songs without one last", () => {
    expect(titles(arrange(songs, "artist", []))).toEqual([
      ["Anna", ["Again"]],
      ["John Newton", ["Amazing Grace"]],
      ["Unknown", ["1999"]],
      ["Тестова група", ["Вечір"]],
      ["Тестовий гурт", ["Ранок"]],
      ["", ["Ballad"]],
    ]);
  });

  it("puts recently opened songs first, then the rest by title", () => {
    const recent = [
      "old/Тестова група - Вечір.txt",
      "Gone - Deleted.txt",
      "Ballad.txt",
    ];
    expect(titles(arrange(songs, "recent", recent))).toEqual([
      ["", ["Вечір", "Ballad", "Again", "Amazing Grace", "Ранок", "1999"]],
    ]);
  });

  it("keeps letters with marks apart, each after its plain letter", () => {
    const names = [
      "Їде.txt",
      "Іней.txt",
      "Ґанок.txt",
      "Гора.txt",
      "Ёлка.txt",
      "Ель.txt",
      "Émile.txt",
      "Every.txt",
    ];
    const groups = arrange(
      names.map((path) => ({ path })),
      "title",
      [],
    );
    expect(groups.map((group) => group.label)).toEqual([
      "E",
      "É",
      "Г",
      "Ґ",
      "Е",
      "Ё",
      "І",
      "Ї",
    ]);
  });

  it("keeps that letter order in the views without letter headings", () => {
    const paths = ["Гурт - Їде.txt", "Гурт - Іней.txt"];
    const order = (sort: "artist" | "recent") =>
      arrange(
        paths.map((path) => ({ path })),
        sort,
        [],
      ).flatMap((group) => group.songs.map((song) => song.title));
    expect(order("artist")).toEqual(["Іней", "Їде"]);
    expect(order("recent")).toEqual(["Іней", "Їде"]);
  });

  it("orders artist headings by the same letter rules", () => {
    const paths = [
      "Їжаки - A.txt",
      "Ірина - B.txt",
      "Ґанок - C.txt",
      "Гурт - D.txt",
    ];
    const groups = arrange(
      paths.map((path) => ({ path })),
      "artist",
      [],
    );
    expect(groups.map((group) => group.label)).toEqual([
      "Гурт",
      "Ґанок",
      "Ірина",
      "Їжаки",
    ]);
  });

  it("puts artists starting with a number after the others, by value", () => {
    const paths = ["10 Years - A.txt", "Abba - B.txt", "2 Cellos - C.txt"];
    const groups = arrange(
      paths.map((path) => ({ path })),
      "artist",
      [],
    );
    expect(groups.map((group) => group.label)).toEqual([
      "Abba",
      "2 Cellos",
      "10 Years",
    ]);
  });

  it("groups a title starting with a small letter under the capital", () => {
    const [group] = arrange([{ path: "ой.txt" }], "title", []);
    expect(group!.label).toBe("О");
  });

  it("puts songs without an artist last, after an artist named #", () => {
    const paths = ["# - One.txt", "Two.txt", "Abba - Three.txt"];
    const groups = arrange(
      paths.map((path) => ({ path })),
      "artist",
      [],
    );
    expect(groups.map((group) => group.label)).toEqual(["Abba", "#", ""]);
  });

  it("orders songs with the same title by artist, and numbers by value", () => {
    const same = ["Zed - Song 10.txt", "Zed - Song 2.txt", "Abe - Song 2.txt"];
    const [group] = arrange(
      same.map((path) => ({ path })),
      "title",
      [],
    );
    expect(group!.songs.map((song) => song.path)).toEqual([
      "Abe - Song 2.txt",
      "Zed - Song 2.txt",
      "Zed - Song 10.txt",
    ]);
  });

  it("keeps each song's own fields and adds its name", () => {
    const [group] = arrange([{ path: "A - B.txt", state: "new" }], "title", []);
    expect(group!.songs[0]).toEqual({
      path: "A - B.txt",
      state: "new",
      folder: "",
      artist: "A",
      title: "B",
    });
  });

  it("returns no groups without songs", () => {
    expect(arrange([], "artist", [])).toEqual([]);
  });
});
