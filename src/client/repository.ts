import "client-only";
import type { SongText } from "@/shared/api";
import type { Db, LocalSong, SongStore } from "./db";

const WAITING = new Set(["modified", "new", "deleted"]);

const edited = (song: LocalSong, text: string): LocalSong => ({
  ...song,
  text,
  rev: song.rev + 1,
  updatedAt: Date.now(),
  state:
    song.state === "conflict" ? "conflict" : song.baseSha ? "modified" : "new",
});

const changed = (
  song: LocalSong,
  state: LocalSong["state"],
  baseSha: string | null,
  text = song.text,
): LocalSong => ({
  path: song.path,
  text,
  baseSha,
  state,
  rev: song.rev + 1,
  updatedAt: Date.now(),
});

// A song forgotten and made again starts again at rev 1, so the text must match too.
const unchanged = (song: LocalSong, sent: LocalSong) =>
  song.rev === sent.rev && song.text === sent.text;

async function takeGitHub(store: SongStore, song: LocalSong) {
  if (!song.remote) {
    await store.delete(song.path);
    return undefined;
  }
  const { sha, text } = song.remote;
  const taken = changed(song, "synced", sha, text);
  await store.put(taken);
  return taken;
}

// Answers only once the change is stored: a full disk fails the commit, not the put.
async function change<T>(db: Db, apply: (store: SongStore) => Promise<T>) {
  const tx = db.transaction("songs", "readwrite");
  const [result] = await Promise.all([apply(tx.store), tx.done]);
  return result;
}

export type Repository = ReturnType<typeof repository>;

export function repository(db: Db) {
  return {
    all: () => db.getAll("songs"),

    async list() {
      return (await db.getAll("songs")).filter((s) => s.state !== "deleted");
    },

    async get(path: string) {
      const song = await db.get("songs", path);
      return song?.state === "deleted" ? undefined : song;
    },

    clear: () => db.clear("songs"),

    async outbox() {
      return (await db.getAll("songs"))
        .filter((song) => WAITING.has(song.state))
        .sort((a, b) => a.updatedAt - b.updatedAt);
    },

    // A song deleted but not yet uploaded keeps its baseSha, so making it again is an edit.
    // A name that differs only in capitals is taken too: a PC keeps one file for both.
    create: (path: string, text: string) =>
      change(db, async (store) => {
        const name = path.toLowerCase();
        const paths = (await store.getAllKeys()).filter(
          (key) => key.toLowerCase() === name,
        );
        const same = await Promise.all(paths.map((key) => store.get(key)));
        if (same.some((song) => song?.state !== "deleted")) return undefined;
        const old = same.find((song) => song?.path === path);
        const blank: LocalSong = {
          path,
          baseSha: null,
          text: "",
          state: "new",
          rev: 0,
          updatedAt: 0,
        };
        const song = edited(old ?? blank, text);
        await store.put(song);
        return song;
      }),

    // seen is the song as the editor last had it. If a pull changed the song since, the
    // editor's base stays, so the upload ends in a conflict instead of overwriting.
    // A change made on this phone that the editor has not seen (another tab) is never
    // saved over: the save is refused. A song forgotten because it was deleted on GitHub
    // is saved again from the editor's copy.
    save: (path: string, text: string, seen: LocalSong) =>
      change(db, async (store) => {
        const song = (await store.get(path)) ?? seen;
        if (song.state === "deleted") return undefined;
        const current = unchanged(song, seen);
        if (!current && song.state !== "synced") return undefined;
        const baseSha = current ? song.baseSha : seen.baseSha;
        const saved = edited({ ...song, baseSha }, text);
        await store.put(saved);
        return saved;
      }),

    // A delete never wins over a newer version on GitHub: in a conflict it drops only the phone's.
    // seen is the song as the screen shows it: one that changed since, or became a conflict or
    // stopped being one, is not deleted (false); an upload alone changes nothing the user sees.
    // A song already gone answers true.
    remove: (path: string, seen: LocalSong) =>
      change(db, async (store) => {
        const song = await store.get(path);
        if (!song || song.state === "deleted") return true;
        const conflict = (s: LocalSong) => s.state === "conflict";
        if (!unchanged(song, seen) || conflict(song) !== conflict(seen)) {
          return false;
        }
        if (song.state === "conflict") await takeGitHub(store, song);
        else if (song.baseSha === null) await store.delete(path);
        else await store.put(changed(song, "deleted", song.baseSha));
        return true;
      }),

    uploaded: (sent: LocalSong, sha: string | null) =>
      change(db, async (store) => {
        const song = await store.get(sent.path);
        if (!song) {
          // A new song deleted during its first upload: its delete goes next.
          if (sha) await store.put(changed(sent, "deleted", sha));
          return;
        }
        if (unchanged(song, sent) || song.state === "deleted") {
          if (sha === null) return store.delete(sent.path);
          const state = song.state === "deleted" ? "deleted" : "synced";
          return store.put({ ...song, baseSha: sha, state });
        }
        await store.put({
          ...song,
          baseSha: sha,
          state: sha ? "modified" : "new",
        });
      }),

    // A delete never wins over a newer version on GitHub: the song comes back with it.
    conflicted: (sent: LocalSong, remote: SongText | null) =>
      change(db, async (store) => {
        const song = await store.get(sent.path);
        if (!song) return;
        if (song.state !== "deleted") {
          return store.put({ ...song, state: "conflict", remote });
        }
        if (!remote) return store.delete(sent.path);
        // GitHub's newer version is the phone's own (an answer was lost), so delete it.
        if (remote.text === song.text) {
          return store.put(changed(song, "deleted", remote.sha));
        }
        await store.put(changed(song, "synced", remote.sha, remote.text));
      }),

    // seen is the song as it was when the list was compared, undefined if it was missing.
    pulled: (seen: LocalSong | undefined, path: string, remote: SongText) =>
      change(db, async (store) => {
        const song = await store.get(path);
        const still = seen
          ? song?.state === "synced" && song.rev === seen.rev
          : !song;
        if (!still) return;
        await store.put({
          path,
          text: remote.text,
          baseSha: remote.sha,
          state: "synced",
          rev: (song?.rev ?? 0) + 1,
          updatedAt: Date.now(),
        });
      }),

    forget: (seen: LocalSong) =>
      change(db, async (store) => {
        const song = await store.get(seen.path);
        if (song?.state === "synced" && song.rev === seen.rev) {
          await store.delete(seen.path);
        }
      }),

    // Both answer the song as stored, the editor's seen for its next save.
    keepMine: (path: string) =>
      change(db, async (store) => {
        const song = await store.get(path);
        if (song?.state !== "conflict") return undefined;
        const baseSha = song.remote?.sha ?? null;
        const kept = changed(song, baseSha ? "modified" : "new", baseSha);
        await store.put(kept);
        return kept;
      }),

    useGitHub: (path: string) =>
      change(db, async (store) => {
        const song = await store.get(path);
        return song?.state === "conflict" ? takeGitHub(store, song) : undefined;
      }),
  };
}
