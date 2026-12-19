import { describe, expect, it } from "vitest";
import {
  deleteChord,
  moveChord,
  putChord,
  putSection,
  replaceChord,
} from "./chord-edit";

const song = "Am      C\nТихо в полі вітер грає";

describe("put a chord above a letter", () => {
  it("makes a chord line when there is none", () => {
    expect(putChord("Тихо в полі\nвітер грає", 1, 2, "Am")).toBe(
      "Тихо в полі\n  Am\nвітер грає",
    );
    expect(putChord("Тихо в полі", 0, 5, "C")).toBe("     C\nТихо в полі");
    expect(putChord("[Приспів]\nТихо в полі", 1, 2, "Am")).toBe(
      "[Приспів]\n  Am\nТихо в полі",
    );
  });

  it("adds it to the chord line above, other chords keep their columns", () => {
    expect(putChord(song, 1, 5, "G")).toBe("Am   G  C\nТихо в полі вітер грає");
    expect(putChord(song, 1, 18, "Dm")).toBe(
      "Am      C         Dm\nТихо в полі вітер грає",
    );
    expect(putChord("Am      C   F\nТихо в", 1, 3, "E")).toBe(
      "Am E    C   F\nТихо в",
    );
    expect(putChord("Intro: Am  G\nТихо в полі вітер", 1, 14, "C")).toBe(
      "Intro: Am  G  C\nТихо в полі вітер",
    );
  });

  it("changes the chord that is already there", () => {
    expect(putChord(song, 1, 1, "Hm")).toBe(
      "Hm      C\nТихо в полі вітер грає",
    );
  });

  it("moves the next chords only when the new one needs the room", () => {
    expect(putChord("Am\nТихо", 1, 2, "C")).toBe("Am C\nТихо");
    expect(putChord("Am  C\nТихо в полі", 1, 3, "G7")).toBe(
      "Am G7 C\nТихо в полі",
    );
  });

  it("reads tabs in the chord line as the screen shows them", () => {
    expect(putChord("Am\tC\r\nТихо в полі вітер", 1, 4, "G")).toBe(
      "Am  G   C\nТихо в полі вітер",
    );
  });
});

describe("change, move and delete a chord", () => {
  it("changes a chord, also inside a group or a chord-only line", () => {
    expect(replaceChord("Intro: Am  G", 0, 8, "Hm")).toBe("Intro: Hm  G");
    expect(replaceChord("Am  C  G\nла", 0, 4, "Cmaj7")).toBe("Am  Cmaj7 G\nла");
    expect(replaceChord("Am  Cmaj7  G\nла", 0, 4, "C")).toBe(
      "Am  C      G\nла",
    );
    expect(replaceChord("(Am-G)  E\nла", 0, 4, "Gsus4")).toBe(
      "(Am-Gsus4) E\nла",
    );
  });

  it("moves a chord while it stays apart from the others", () => {
    const lines = "Am  C\nТихо в полі";
    expect(moveChord(lines, 0, 4, 1)).toBe("Am   C\nТихо в полі");
    expect(moveChord(lines, 0, 4, -1)).toBe("Am C\nТихо в полі");
    expect(moveChord(lines, 0, 1, 1)).toBe(" Am C\nТихо в полі");
    expect(moveChord("Am\nла", 0, 0, 5)).toBe("     Am\nла");
    expect(moveChord("Am-G\nла", 0, 3, 1)).toBe(" Am-G\nла");
  });

  it("deletes a chord, the others keep their columns", () => {
    expect(deleteChord("Am  C  G\nла", 0, 4)).toBe("Am     G\nла");
    expect(deleteChord("Am  C  G\nла", 0, 7)).toBe("Am  C\nла");
    expect(deleteChord("(Am)  C\nла", 0, 1)).toBe("      C\nла");
    expect(deleteChord("Am-G\nла", 0, 3)).toBe("Am\nла");
    expect(deleteChord("Am-G\nла", 0, 0)).toBe("   G\nла");
    expect(deleteChord("Am-G-C\nла", 0, 3)).toBe("Am   C\nла");
  });

  it("removes a chord line that has no chord left", () => {
    expect(deleteChord("Am\nТихо в полі", 0, 1)).toBe("Тихо в полі");
    expect(deleteChord("Am     N.C.\nТихо в полі", 0, 0)).toBe("Тихо в полі");
    expect(deleteChord("| Am |\nла", 0, 2)).toBe("ла");
  });

  it("keeps the label of a line that has no chord left", () => {
    expect(deleteChord("Intro: Am\nла", 0, 7)).toBe("Intro:\nла");
    expect(deleteChord("Intro: Am x2\nла", 0, 7)).toBe("Intro:\nла");
    expect(deleteChord("Capo on 2nd fret: Am\nla", 0, 18)).toBe(
      "Capo on 2nd fret:\nla",
    );
    expect(deleteChord("Intro: |: Am :|\nla", 0, 10)).toBe("Intro:\nla");
    expect(deleteChord("|: Am :|\nla", 0, 3)).toBe("la");
  });

  it("never drops a line when a chord is changed", () => {
    expect(replaceChord("Am  C\nла", 0, 0, "Ам")).toBe("Ам  C\nла");
  });

  it("leaves the text alone when there is nothing to do", () => {
    for (const text of ["Am  C\nла", "Am-G  C\nла"]) {
      expect(replaceChord(text, 0, 2, "G")).toBe(text);
      expect(deleteChord(text, 1, 0)).toBe(text);
      expect(deleteChord(text, 0, 2)).toBe(text);
      expect(replaceChord(text, 1, 0, "G")).toBe(text);
      expect(deleteChord(text, 9, 0)).toBe(text);
      expect(moveChord(text, 0, 2, 1)).toBe(text);
    }
    expect(moveChord("Am  C\nла", 0, 4, -2)).toBe("Am  C\nла");
    expect(moveChord("Am  C\nла", 0, 0, 2)).toBe("Am  C\nла");
    expect(moveChord("Am  C\nла", 0, 0, -1)).toBe("Am  C\nла");
    expect(replaceChord("(Am)  x2\nла", 0, 0, "G")).toBe("(Am)  x2\nла");
    expect(replaceChord("(Am)  x2\nла", 0, 6, "G")).toBe("(Am)  x2\nла");
    for (const [line, column] of [
      [5, 0],
      [-1, 0],
      [1, -1],
    ] as const) {
      expect(putChord("Тихо\nла", line, column, "C")).toBe("Тихо\nла");
    }
  });
});

describe("put a section title", () => {
  it("goes above the line and its chords, apart from the line before", () => {
    expect(putSection(song, 1, "Приспів")).toBe(`Приспів:\n${song}`);
    expect(putSection(`Тихо\n${song}`, 2, "Приспів")).toBe(
      `Тихо\n\nПриспів:\n${song}`,
    );
    expect(putSection("Тихо\n\nвітер", 2, "Verse")).toBe(
      "Тихо\n\nVerse:\nвітер",
    );
    expect(putSection("Тихо", 3, "Verse")).toBe("Тихо");
  });
});
