import { describe, expect, it } from "vitest";
import {
  CHORD_TYPES,
  chordFrom,
  rootsOf,
  sectionNames,
  songChords,
} from "./chord-picker";

describe("the chord picker", () => {
  it("offers the roots in the song's notation", () => {
    expect(rootsOf("Am\nla\n")).toEqual(
      "C C# D Eb E F F# G Ab A Bb B".split(" "),
    );
    expect(rootsOf("Am   H7\nla\n")).toEqual(
      "C C# D Eb E F F# G Ab A B H".split(" "),
    );
  });

  it("offers the chords already in the song, each once, in their order", () => {
    expect(songChords("Intro: Am G\n\nAm  C/G\nla la\nE7-Am\n")).toEqual([
      "Am",
      "G",
      "C/G",
      "E7",
    ]);
  });

  it("reads a chord as root, type and bass", () => {
    expect(chordFrom("F#m7/C#")).toEqual({
      root: "F#",
      type: "m7",
      bass: "C#",
    });
    expect(chordFrom("Bb")).toEqual({ root: "Bb", type: "", bass: null });
    expect(chordFrom("Am7b5")).toEqual({
      root: "A",
      type: "m7b5",
      bass: null,
    });
    expect(CHORD_TYPES[0]).toBe("");
  });

  it("names the sections in the language of the lyrics", () => {
    expect(sectionNames("Am\nРанок тихо стука у вікно\n")).toEqual([
      "Куплет",
      "Приспів",
      "Бридж",
      "Вступ",
    ]);
    expect(sectionNames("Am\nУтро тихо стучит в окно, ёжик\n")).toEqual([
      "Куплет",
      "Припев",
      "Бридж",
      "Вступление",
    ]);
    expect(sectionNames("")).toEqual(["Verse", "Chorus", "Bridge", "Intro"]);
  });
});
