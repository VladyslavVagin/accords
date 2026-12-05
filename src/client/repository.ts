import "client-only";
import type { Db, LocalSong } from "./db";

const WAITING = new Set(["modified", "new", "deleted"]);

const edited = (song: LocalSong, text: string): LocalSong => ({
  ...song,
  text,
  rev: song.rev + 1,
  updatedAt: Date.now(),
  state:
    song.state === "conflict" ? "conflict" : song.baseSha ? "modified" : "new",
});

export function repository(db: Db) {
  return {
    async list() {
      return (await db.getAll("songs")).filter((s) => s.state !== "deleted");
    },

    get: (path: string) => db.get("songs", path),

    async outbox() {
      return (await db.getAll("songs"))
        .filter((song) => WAITING.has(song.state))
        .sort((a, b) => a.updatedAt - b.updatedAt);
    },

    // A song deleted but not yet uploaded keeps its baseSha, so making it again is an edit.
    async create(path: string, text: string) {
      const store = db.transaction("songs", "readwrite").store;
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
    },

    async save(path: string, text: string) {
      const store = db.transaction("songs", "readwrite").store;
      const song = await store.get(path);
      if (!song || song.state === "deleted") return false;
      await store.put(edited(song, text));
      return true;
    },

    async remove(path: string) {
      const store = db.transaction("songs", "readwrite").store;
      const song = await store.get(path);
      if (!song || song.state === "deleted") return;
      if (song.baseSha === null) return store.delete(path);
      await store.put({
        ...song,
        state: "deleted",
        rev: song.rev + 1,
        updatedAt: Date.now(),
      });
    },
  };
}
