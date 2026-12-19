import { describe, expect, it } from "vitest";
import {
  keysFromSteps,
  opened,
  parsePrefs,
  prefsText,
  readPrefs,
  setSongPrefs,
  songPrefs,
  toggleFavorite,
  writePrefs,
} from "./prefs";

const memory = (stored?: string) => {
  const data = new Map<string, string>();
  if (stored !== undefined) data.set("accords.prefs", stored);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

const SONG = { transpose: 0, key: null, scrollSpeed: 1, fitWidth: false };

const DEFAULTS = {
  favorites: [],
  recent: [],
  songs: {},
  theme: "auto",
  textSize: 18,
  filters: {
    favorites: false,
    recent: false,
    artists: [],
    keys: [],
    tags: [],
    unsynced: false,
  },
  sort: "title",
};

describe("preferences", () => {
  it("starts from defaults and remembers what was written", () => {
    const storage = memory();
    expect(readPrefs(storage)).toEqual(DEFAULTS);
    const prefs = {
      ...readPrefs(storage),
      theme: "dark" as const,
      sort: "recent" as const,
    };
    writePrefs(prefs, storage);
    expect(readPrefs(storage)).toEqual(prefs);
  });

  it("falls back to the default for each damaged value only", () => {
    const stored = JSON.stringify({
      favorites: ["Ранок.txt"],
      theme: "purple",
      songs: {
        "Ранок.txt": { transpose: "x", key: 5, fitWidth: true },
        "Вечір.txt": { transpose: 2, key: "Bm" },
        "Ніч.txt": null,
      },
      filters: { tags: ["old"], recent: 1 },
    });
    expect(readPrefs(memory(stored))).toEqual({
      ...DEFAULTS,
      favorites: ["Ранок.txt"],
      songs: {
        "Ранок.txt": { ...SONG, fitWidth: true },
        "Вечір.txt": { ...SONG, transpose: 2, key: "Bm" },
        "Ніч.txt": SONG,
      },
      filters: { ...DEFAULTS.filters, tags: ["old"] },
    });
  });

  it("starts from defaults when the stored text is not settings", () => {
    for (const stored of ["{", "null", "5", '"x"']) {
      expect(readPrefs(memory(stored))).toEqual(DEFAULTS);
    }
  });

  it("starts from defaults where there is no storage, as on the server", () => {
    expect(readPrefs()).toEqual(DEFAULTS);
  });

  it("reads the stored text, and parses it on its own", () => {
    const text = JSON.stringify({ theme: "dark" });
    expect(prefsText(memory(text))).toBe(text);
    expect(prefsText()).toBeNull();
    expect(parsePrefs(text)).toEqual({ ...DEFAULTS, theme: "dark" });
    expect(parsePrefs(null)).toEqual(DEFAULTS);
  });

  it("stars and unstars a song", () => {
    const starred = toggleFavorite(readPrefs(memory()), "Ранок.txt");
    expect(starred.favorites).toEqual(["Ранок.txt"]);
    expect(toggleFavorite(starred, "Ранок.txt").favorites).toEqual([]);
  });

  it("keeps the 30 most recently opened songs, newest first", () => {
    let prefs = readPrefs(memory());
    for (let i = 0; i < 31; i++) prefs = opened(prefs, `${i}.txt`);
    prefs = opened(prefs, "5.txt");
    expect(prefs.recent).toHaveLength(30);
    expect(prefs.recent.slice(0, 3)).toEqual(["5.txt", "30.txt", "29.txt"]);
    expect(prefs.recent).not.toContain("0.txt");
  });

  it("remembers key, speed and fit for each song", () => {
    const prefs = readPrefs(memory());
    expect(songPrefs(prefs, "Ранок.txt")).toEqual(SONG);
    const changed = setSongPrefs(
      setSongPrefs(prefs, "Ранок.txt", { key: "Bm" }),
      "Ранок.txt",
      { fitWidth: true },
    );
    expect(songPrefs(changed, "Ранок.txt")).toEqual({
      ...SONG,
      key: "Bm",
      fitWidth: true,
    });
    expect(songPrefs(changed, "Вечір.txt").key).toBeNull();
  });

  it("turns a key change kept as steps into the key it played, from this device's copy", async () => {
    const storage = memory(
      JSON.stringify({
        songs: {
          "Ранок.txt": { transpose: 2, fitWidth: true },
          "Вечір.txt": { scrollSpeed: 2 },
          "Gone.txt": { transpose: 3 },
        },
      }),
    );
    const texts: Record<string, string> = {
      "Ранок.txt": "Key: Am\n\nAm\nla\n",
      "Вечір.txt": "G\nla\n",
    };
    await keysFromSteps(async (path) => texts[path], storage);
    expect(readPrefs(storage).songs).toEqual({
      "Ранок.txt": { ...SONG, key: "Bm", fitWidth: true },
      "Вечір.txt": { ...SONG, scrollSpeed: 2 },
      "Gone.txt": SONG,
    });
  });

  it("leaves a key another tab turned and chose meanwhile", async () => {
    const storage = memory(
      JSON.stringify({ songs: { "Ранок.txt": { transpose: 2 } } }),
    );
    await keysFromSteps(async () => {
      const chosen = { transpose: 0, key: "G" };
      writePrefs(
        setSongPrefs(readPrefs(storage), "Ранок.txt", chosen),
        storage,
      );
      return "Am\nla\n";
    }, storage);
    expect(songPrefs(readPrefs(storage), "Ранок.txt").key).toBe("G");
  });
});
