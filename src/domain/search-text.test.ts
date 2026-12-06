import { describe, expect, it } from "vitest";
import { foldForSearch, marks, oneTypo, words } from "./search-text";

const STRESS = String.fromCharCode(0x301);
const BREVE = String.fromCharCode(0x306);
const DIAERESIS = String.fromCharCode(0x308);

describe("search text", () => {
  it("ignores capitals and accents, with ё as е", () => {
    expect(foldForSearch(`Ёлка МО${STRESS}РЕ Café Über`)).toBe(
      "елка море cafe uber",
    );
  });

  it("keeps й and ї, which are letters of their own", () => {
    expect(foldForSearch(`Їжак ЙОГО Раи${BREVE} І${DIAERESIS}ж`)).toBe(
      "їжак його рай їж",
    );
  });

  it("drops apostrophes, whichever one was typed", () => {
    expect(foldForSearch("Пам'ять пам’ять памʼять Don't")).toBe(
      "память память память dont",
    );
    expect(foldForSearch("пам`ять пам´ять пам‘ять")).toBe(
      "память память память",
    );
  });

  it("tells the words one typo apart: a letter added, dropped or changed", () => {
    expect(oneTypo("sweat", "sweet")).toBe(true);
    expect(oneTypo("lovly", "lovely")).toBe(true);
    expect(oneTypo("lovely", "lovly")).toBe(true);
    expect(oneTypo("aa", "aaa")).toBe(true);
    expect(oneTypo("сонце", "сонце")).toBe(true);
    expect(oneTypo("ab", "ba")).toBe(false);
    expect(oneTypo("sweat", "sweets")).toBe(false);
    expect(oneTypo("abc", "abcde")).toBe(false);
  });

  it("splits a folded text into words at spaces, punctuation and symbols", () => {
    expect(words("9-й вал,\tдва|три  rock+roll!")).toEqual([
      "9",
      "й",
      "вал",
      "два",
      "три",
      "rock",
      "roll",
    ]);
    expect(words(" — ")).toEqual([]);
  });

  it("marks the words found in the text as it is written", () => {
    expect(marks("Amazing grace! How sweet", ["grace", "amazing"])).toEqual([
      { text: "Amazing", found: true },
      { text: " ", found: false },
      { text: "grace", found: true },
      { text: "! How sweet", found: false },
    ]);
  });

  it("marks words with accents and apostrophes by their folded form", () => {
    expect(
      marks(`Ёлка, пам'ять, МО${STRESS}РЕ`, ["елка", "память", "море"]),
    ).toEqual([
      { text: "Ёлка", found: true },
      { text: ", ", found: false },
      { text: "пам'ять", found: true },
      { text: ", ", found: false },
      { text: `МО${STRESS}РЕ`, found: true },
    ]);
    expect(marks("пам´ять", ["память"])).toEqual([
      { text: "пам´ять", found: true },
    ]);
    expect(marks("no match", ["word"])).toEqual([
      { text: "no match", found: false },
    ]);
  });
});
