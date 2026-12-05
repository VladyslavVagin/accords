import "client-only";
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

// Answers only once the change is stored: a full disk fails the commit, not the put.
async function change<T>(db: Db, apply: (store: SongStore) => Promise<T>) {
  const tx = db.transaction("songs", "readwrite");
  const [result] = await Promise.all([apply(tx.store), tx.done]);
  return result;
}

export function repository(db: Db) {
  return {
    async list() {
      return (await db.getAll("songs")).filter((s) => s.state !== "deleted");
    },

    async get(path: string) {
      const song = await db.get("songs", path);
      return song?.state === "deleted" ? undefined : song;
    },

    async outbox() {
      return (await db.getAll("songs"))
        .filter((song) => WAITING.has(song.state))
        .sort((a, b) => a.updatedAt - b.updatedAt);
    },

    // A song deleted but not yet uploaded keeps its baseSha, so making it again is an edit.
    create: (path: string, text: string) =>
      change(db, async (store) => {
        const old = await store.get(path);
        if (old && old.state !== "deleted") return false;
        const blank: LocalSong = {
          path,
          baseSha: null,
          text: "",
          state: "new",
          rev: 0,
          updatedAt: 0,
        };
        await store.put(edited(old ?? blank, text));
        return true;
      }),

    save: (path: string, text: string) =>
      change(db, async (store) => {
        const song = await store.get(path);
        if (!song || song.state === "deleted") return false;
        await store.put(edited(song, text));
        return true;
      }),

    remove: (path: string) =>
      change(db, async (store) => {
        const song = await store.get(path);
        if (!song || song.state === "deleted") return;
        if (song.baseSha === null) return store.delete(path);
        await store.put({
          ...song,
          state: "deleted",
          rev: song.rev + 1,
          updatedAt: Date.now(),
        });
      }),
  };
}
