import { describe, expect, it } from "vitest";
import fileNames from "../../tests/fixtures/file-names.json";
import { fileName, parseSongPath, songPath } from "./song-name";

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
});
