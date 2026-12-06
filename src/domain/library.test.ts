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
      ["", ["Вечір", "Ballad", "1999", "Again", "Amazing Grace", "Ранок"]],
    ]);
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
