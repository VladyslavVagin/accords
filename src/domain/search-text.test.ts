import { describe, expect, it } from "vitest";
import { foldForSearch, searchText } from "./search-text";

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

  it("keeps only the lyrics of a song", () => {
    const song =
      "Tags: russian\nKey: Am\nAm  C\nЁлка в лесу\n[Chorus]\nG\nМоре";
    expect(searchText(song)).toBe("елка в лесу\n[chorus]\nморе");
  });
});
