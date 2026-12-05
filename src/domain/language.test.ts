import { describe, expect, it } from "vitest";
import cases from "../../tests/fixtures/languages.json";
import { languages } from "./language";

describe("song language", () => {
  it.each(cases)(
    "case %# finds $languages",
    ({ text, languages: expected }) => {
      expect(languages(text)).toEqual(expected);
    },
  );

  it("does not count the info lines", () => {
    const song = "Tags: ukrainian, new, christmas\nЇде вітер\n";
    expect(languages(song)).toEqual(["ukrainian"]);
  });
});
