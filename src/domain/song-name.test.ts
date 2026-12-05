import { describe, expect, it } from "vitest";
import fileNames from "../../tests/fixtures/file-names.json";
import { fileName, isSafeSongPath, parseSongPath, songPath } from "./song-name";

describe("song names", () => {
  it.each(fileNames)(
    "names '$artist' + '$title' as '$name'",
    ({ artist, title, name }) => {
      expect(fileName(artist, title)).toBe(name);
    },
  );

  it("reads the folder, artist and title from a path", () => {
    expect(parseSongPath("Океан Ельзи - Обійми.txt")).toEqual({
      folder: "",
      artist: "Океан Ельзи",
      title: "Обійми",
    });
    expect(parseSongPath("old/Ранок.txt")).toEqual({
      folder: "old",
      artist: "",
      title: "Ранок",
    });
    expect(parseSongPath("a/b/Band - Song - Live.txt")).toEqual({
      folder: "a/b",
      artist: "Band",
      title: "Song - Live",
    });
    expect(parseSongPath("Ранок")).toEqual({
      folder: "",
      artist: "",
      title: "Ранок",
    });
  });

  it("builds the same path back", () => {
    for (const path of [
      "Океан Ельзи - Обійми.txt",
      "old/Ранок.txt",
      "a/b/Band - Song - Live.txt",
    ]) {
      expect(songPath(parseSongPath(path))).toBe(path);
    }
    expect(songPath({ folder: "new", artist: "AC/DC", title: "Song?" })).toBe(
      "new/ACDC - Song.txt",
    );
  });

  it("accepts only song paths a PC can check out", () => {
    const BREVE = String.fromCharCode(0x306);
    const good = [
      ...fileNames.map(({ name }) => name),
      "old/Океан Ельзи - Обійми.txt",
      "a/b/Band - Song (Live).txt",
      "Con Air.txt",
      `${"a".repeat(196)}.txt`,
    ];
    const bad = [
      "Ранок",
      "Ранок.TXT",
      `${String.fromCharCode(0xd800)}.txt`,
      ".txt",
      "old/.txt",
      "/Ранок.txt",
      "old//Ранок.txt",
      "../Ранок.txt",
      "old/../Ранок.txt",
      "./Ранок.txt",
      "old./Ранок.txt",
      "old /Ранок.txt",
      "a:b.txt",
      "a?.txt",
      'a".txt',
      "a|b.txt",
      "a\\b.txt",
      "a\tb.txt",
      "con.txt",
      "Con.Live.txt",
      "CON .txt",
      "aux/Ранок.txt",
      `Ри${BREVE}.txt`,
      `${"a".repeat(197)}.txt`,
    ];
    for (const path of good) expect(isSafeSongPath(path), path).toBe(true);
    for (const path of bad) expect(isSafeSongPath(path), path).toBe(false);
  });
});
