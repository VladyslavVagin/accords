import "client-only";
import {
  ApiError,
  deleteSong,
  listSongs,
  readSongs,
  saveSong,
} from "./api-client";
import type { LocalSong } from "./db";
import type { Repository } from "./repository";

// settings: the server cannot work with its settings, or GitHub refuses its token or repository.
export type SyncResult =
  "synced" | "offline" | "login" | "unavailable" | "settings";

const BATCH = 100;
const REFUSED = new Set([400, 413]);
// rev alone repeats for a song forgotten and made again, so the text is part of the version.
const version = (song: LocalSong) =>
  JSON.stringify([song.path, song.rev, song.text]);

// One song at a time, oldest first; a song saved again during its upload goes again.
async function push(songs: Repository) {
  const sent = new Set<string>();
  const next = async () =>
    (await songs.outbox()).find((song) => !sent.has(version(song)));
  for (let song = await next(); song; song = await next()) {
    sent.add(version(song));
    try {
      const answer =
        song.state === "deleted"
          ? await deleteSong(song.path, song.baseSha!)
          : await saveSong(song.path, song.text, song.baseSha);
      if ("conflict" in answer) await songs.conflicted(song, answer.conflict);
      else await songs.uploaded(song, answer.sha);
    } catch (error) {
      // The server refused this song (a bad name, too large): it stays waiting, the others go.
      if (!(error instanceof ApiError && REFUSED.has(error.status)))
        throw error;
    }
  }
}

// again: every song kept unchanged here is downloaded again, as one may have been damaged.
async function pull(songs: Repository, again: boolean) {
  const remote = await listSongs();
  const local = new Map<string, LocalSong>(
    (await songs.all()).map((song) => [song.path, song]),
  );
  const changed = remote.filter(({ path, sha }) => {
    const song = local.get(path);
    return (
      !song || (song.state === "synced" && (again || song.baseSha !== sha))
    );
  });
  for (let i = 0; i < changed.length; i += BATCH) {
    const group = changed.slice(i, i + BATCH);
    const shas = [...new Set(group.map((song) => song.sha))];
    const texts = new Map(
      (await readSongs(shas)).map((song) => [song.sha, song.text]),
    );
    for (const { path, sha } of group) {
      const text = texts.get(sha);
      if (text !== undefined) {
        await songs.pulled(local.get(path), path, { sha, text });
      }
    }
  }
  const paths = new Set(remote.map((song) => song.path));
  for (const song of local.values()) {
    if (song.state === "synced" && !paths.has(song.path)) {
      await songs.forget(song);
    }
  }
}

// One sync at a time, also across tabs.
export async function sync(
  songs: Repository,
  { again = false } = {},
): Promise<SyncResult> {
  return navigator.locks.request("accords-sync", async () => {
    try {
      await push(songs);
      await pull(songs, again);
      return "synced";
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.status === 0) return "offline";
      if (error.status === 500) return "settings";
      return error.status === 401 ? "login" : "unavailable";
    }
  });
}

// App start, back online and app visible again; the Refresh button calls sync itself.
export function syncWhenNeeded(start: () => unknown) {
  const run = () => void start();
  const visible = () => document.visibilityState === "visible" && run();
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", visible);
  run();
  return () => {
    window.removeEventListener("online", run);
    document.removeEventListener("visibilitychange", visible);
  };
}

// Logged out, the songs go once a sync running ends: its next request is refused, so it puts
// nothing back after them.
export async function forgetAll(songs: Repository) {
  await navigator.locks.request("accords-sync", () => songs.clear());
}
