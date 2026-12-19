import { detectNotation, lineChords, splitLines } from "./chords";
import { languages } from "./language";

export const CHORD_TYPES = [
  ...["", "m", "7", "m7", "maj7", "sus2", "sus4"],
  ...["dim", "aug", "6", "9", "add9"],
];

// In H notation H is B, and B is B flat.
export function rootsOf(text: string): string[] {
  const { hMode } = detectNotation(text);
  return [
    ..."C C# D Eb E F F# G Ab A".split(" "),
    ...(hMode ? ["B", "H"] : ["Bb", "B"]),
  ];
}

export const songChords = (text: string) => [
  ...new Set(splitLines(text).flatMap(lineChords)),
];

// A type the picker has not is left out, so the chord changes only when one is chosen.
export function chordFrom(chord: string) {
  const [, root = null, type = "", bass = null] =
    /^([A-H][#b]?)(.*?)(?:\/([A-H][#b]?))?$/.exec(chord) ?? [];
  return { root, type: CHORD_TYPES.includes(type) ? type : "", bass };
}

const SECTIONS = {
  ukrainian: ["Куплет", "Приспів", "Бридж", "Вступ"],
  russian: ["Куплет", "Припев", "Бридж", "Вступление"],
  english: ["Verse", "Chorus", "Bridge", "Intro"],
};

export const sectionNames = (text: string) =>
  SECTIONS[languages(text)[0] ?? "english"];
