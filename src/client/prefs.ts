import "client-only";
import { z } from "zod";
import { nextKey } from "@/domain/meta";

const KEY = "accords.prefs";
export const TEXT_SIZES = { min: 8, max: 36, step: 2 };
const RECENT = 30;

// Each value falls back to its default alone, so one damaged value never resets the rest.
// key: one chosen with Key − / + and not saved into the song yet. transpose: steps kept by
// versions before it, turned into a key when the songs open.
const song = z.object({
  transpose: z.int().catch(0),
  key: z.string().nullable().catch(null),
  scrollSpeed: z.number().catch(1),
  fitWidth: z.boolean().catch(false),
});

const filters = z.object({
  favorites: z.boolean().catch(false),
  recent: z.boolean().catch(false),
  artists: z.array(z.string()).catch([]),
  keys: z.array(z.string()).catch([]),
  tags: z.array(z.string()).catch([]),
  unsynced: z.boolean().catch(false),
});

const prefs = z.object({
  favorites: z.array(z.string()).catch([]),
  recent: z.array(z.string()).catch([]),
  songs: z
    .record(
      z.string(),
      song.catch(() => song.parse({})),
    )
    .catch({}),
  theme: z.enum(["auto", "dark", "light"]).catch("auto"),
  textSize: z.number().catch(18),
  filters: filters.catch(() => filters.parse({})),
  sort: z.enum(["title", "artist", "recent"]).catch("title"),
});

export type Prefs = z.infer<typeof prefs>;
export type SongPrefs = z.infer<typeof song>;
type Store = Pick<Storage, "getItem" | "setItem">;

// No storage (the server, or a browser that refuses it) reads as nothing stored.
export function prefsText(storage?: Store) {
  try {
    return (storage ?? localStorage).getItem(KEY);
  } catch {
    return null;
  }
}

export function parsePrefs(text: string | null): Prefs {
  try {
    return prefs.parse(JSON.parse(text ?? "{}"));
  } catch {
    return prefs.parse({});
  }
}

export const readPrefs = (storage?: Store) => parsePrefs(prefsText(storage));

export const writePrefs = (value: Prefs, storage: Store = localStorage) =>
  storage.setItem(KEY, JSON.stringify(value));

export const toggleFavorite = (value: Prefs, path: string): Prefs => ({
  ...value,
  favorites: value.favorites.includes(path)
    ? value.favorites.filter((p) => p !== path)
    : [...value.favorites, path],
});

export const opened = (value: Prefs, path: string): Prefs => ({
  ...value,
  recent: [path, ...value.recent.filter((p) => p !== path)].slice(0, RECENT),
});

export const songPrefs = (value: Prefs, path: string): SongPrefs =>
  value.songs[path] ?? song.parse({});

export const setSongPrefs = (
  value: Prefs,
  path: string,
  change: Partial<SongPrefs>,
): Prefs => ({
  ...value,
  songs: { ...value.songs, [path]: { ...songPrefs(value, path), ...change } },
});

// Read from this device's copy before a sync can replace it, so each plays the key it played.
export async function keysFromSteps(
  textOf: (path: string) => Promise<string | undefined>,
  storage?: Store,
) {
  const moved = Object.entries(readPrefs(storage).songs).filter(
    ([, song]) => song.transpose,
  );
  const keys = await Promise.all(
    moved.map(async ([path, { transpose }]) => {
      const text = await textOf(path);
      return [
        path,
        text === undefined ? null : nextKey(text, null, transpose),
      ] as const;
    }),
  );
  if (!keys.length) return;
  let value = readPrefs(storage);
  // Skips a song another tab turned meanwhile: a key may have been chosen there since.
  for (const [path, key] of keys) {
    if (songPrefs(value, path).transpose) {
      value = setSongPrefs(value, path, { key, transpose: 0 });
    }
  }
  writePrefs(value, storage);
}
