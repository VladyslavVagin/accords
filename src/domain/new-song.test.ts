import { describe, expect, it } from "vitest";
import { type Draft, draftOf, NEW_SONG, songFromForm } from "./new-song";

const form = (change: Partial<Draft>): Draft => ({
  ...NEW_SONG,
  artist: "Тестовий гурт",
  title: "Ранок",
  ...change,
});

describe("a new song", () => {
  it("is named after its artist and title, with the tag new and the language of its lyrics", () => {
    const text = "Am      C\nРанок тихо, їде віз\n";
    expect(songFromForm(form({ key: "Am", text }))).toEqual({
      path: "Тестовий гурт - Ранок.txt",
      text: `Tags: new, ukrainian\nKey: Am\n\n${text}`,
    });
    expect(songFromForm(form({ artist: " ", text: "la" }))).toMatchObject({
      path: "Ранок.txt",
    });
  });

  it("keeps the tags typed, once each, before a language not named yet", () => {
    const tags = "new, Christmas, christmas, , Ukrainian";
    expect(songFromForm(form({ tags, text: "Їде віз\n" }))).toMatchObject({
      text: "Tags: new, Christmas, Ukrainian\n\nЇде віз\n",
    });
  });

  it("takes the info lines pasted into the text, the key typed first", () => {
    const text = "Key: C\nCapo: 2\nTags: old\n\nC\nla la\n";
    expect(songFromForm(form({ text }))).toMatchObject({
      text: "Tags: new, old, english\nKey: C\nCapo: 2\n\nC\nla la\n",
    });
    expect(songFromForm(form({ key: " D ", text }))).toMatchObject({
      text: "Tags: new, old, english\nKey: D\nCapo: 2\n\nC\nla la\n",
    });
  });

  it("writes the lines as a PC reads them, with nothing above them when there is no info", () => {
    expect(songFromForm(form({ tags: "", text: "1 2 3\r\n4\r\n" }))).toEqual({
      path: "Тестовий гурт - Ранок.txt",
      text: "1 2 3\n4\n",
    });
  });

  it("asks for a title, and an artist, with letters or numbers", () => {
    for (const title of ["", "  ", "???"]) {
      expect(songFromForm(form({ title }))).toEqual({
        field: "title",
        problem: "Write a title.",
      });
    }
    expect(songFromForm(form({ artist: "..." }))).toEqual({
      field: "artist",
      problem: "Write the artist with letters or numbers, or leave it empty.",
    });
  });

  it("keeps the dash that parts the artist from the title for that alone", () => {
    expect(songFromForm(form({ artist: "Гурт  -  Інший" }))).toEqual({
      field: "artist",
      problem: 'Write the artist without " - ": it comes before the title.',
    });
    expect(songFromForm(form({ artist: "", title: "Гурт - Ранок" }))).toEqual({
      field: "title",
      problem: 'Fill in the artist, or write the title without " - ".',
    });
    expect(songFromForm(form({ title: "Ранок - live" }))).toMatchObject({
      path: "Тестовий гурт - Ранок - live.txt",
    });
    // As the file name has it, without the signs a PC can't take.
    for (const artist of ["Гурт -", "Гурт -: Інший"]) {
      expect(songFromForm(form({ artist }))).toMatchObject({ field: "artist" });
    }
    expect(songFromForm(form({ artist: "", title: "Гурт -: Ранок" }))).toEqual(
      expect.objectContaining({ field: "title" }),
    );
    expect(songFromForm(form({ artist: "", title: " - Ранок" }))).toMatchObject(
      { path: "- Ранок.txt" },
    );
    // In the order of the fields: the artist before the key.
    expect(
      songFromForm(form({ artist: "Гурт -", key: "A minor" })),
    ).toMatchObject({
      field: "artist",
    });
    expect(songFromForm(form({ artist: " AC/DC  " }))).toMatchObject({
      path: "ACDC - Ранок.txt",
    });
  });

  it("asks for a key that is a chord", () => {
    expect(songFromForm(form({ key: "A minor" }))).toEqual({
      field: "key",
      problem: "Write the key as a chord, like Am or F#.",
    });
  });

  it("asks for a name short enough for a PC", () => {
    expect(
      songFromForm(form({ title: "а".repeat(200), key: "A minor" })),
    ).toEqual({
      field: "title",
      problem: "Make the title shorter.",
    });
  });
});

describe("a form filled in from a song", () => {
  it("has its artist, title, key and tags, with new, and the rest of its text", () => {
    const text =
      "Tags: ukrainian, old\r\nKey: Am\r\nCapo: 2\r\n\r\nAm\r\nРанок\r\n";
    expect(draftOf("old/Тестовий гурт - Ранок.txt", text)).toEqual({
      artist: "Тестовий гурт",
      title: "Ранок",
      key: "Am",
      tags: "new, ukrainian, old",
      text: "Capo: 2\n\nAm\nРанок\n",
    });
  });

  it("makes the same song again, under its new name", () => {
    const text = "Tags: new, ukrainian\nKey: Am\n\nAm\nРанок тихо, їде віз\n";
    const copy = draftOf("Тестовий гурт - Ранок.TXT", text);
    expect(copy).toMatchObject({
      title: "Ранок",
      tags: "new, ukrainian",
      text: "Am\nРанок тихо, їде віз\n",
    });
    expect(songFromForm({ ...copy, title: "Ранок (2)" })).toEqual({
      path: "Тестовий гурт - Ранок (2).txt",
      text,
    });
  });
});
