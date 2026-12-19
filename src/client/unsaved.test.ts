import { describe, expect, it, vi } from "vitest";
import type { LocalSong } from "./db";
import { keepUnsaved, readUnsaved, type Unsaved } from "./unsaved";

const memory = (stored?: string) => {
  const data = new Map<string, string>();
  if (stored !== undefined) data.set("accords.unsaved", stored);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};

const SEEN: LocalSong = {
  path: "Тестовий гурт - Ранок.txt",
  baseSha: "s1",
  text: "Am\nРанок\n",
  state: "synced",
  rev: 3,
  remote: { sha: "s2", text: "C\nРанок\n" },
  updatedAt: 5,
};
const EDITED: Unsaved = { screen: "edit", seen: SEEN, text: "G\nМій ранок\n" };
const FORM = { artist: "", title: "Ранок", key: "", tags: "new", text: "Am" };
const NEW: Unsaved = {
  screen: "new",
  draft: { ...FORM, title: "" },
  form: FORM,
};

describe("what is typed and not saved", () => {
  it("is kept with the song as it was opened, or the form as it started", () => {
    const storage = memory();
    expect(readUnsaved(storage)).toBeNull();
    keepUnsaved(EDITED, storage);
    expect(readUnsaved(storage)).toEqual(EDITED);
    keepUnsaved(NEW, storage);
    expect(readUnsaved(storage)).toEqual(NEW);
    keepUnsaved(null, storage);
    expect(readUnsaved(storage)).toBeNull();
  });

  it("reads as nothing when damaged, or where there is no storage", () => {
    expect(readUnsaved(memory("{"))).toBeNull();
    expect(readUnsaved(memory('{"screen":"edit","text":"G"}'))).toBeNull();
    const refused = {
      getItem: () => {
        throw new Error("refused");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {},
    };
    expect(readUnsaved(refused)).toBeNull();
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => keepUnsaved(EDITED, refused)).not.toThrow();
    expect(console.error).toHaveBeenCalledOnce();
  });
});
