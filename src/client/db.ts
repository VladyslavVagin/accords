import "client-only";
import {
  type DBSchema,
  type IDBPDatabase,
  type IDBPObjectStore,
  openDB,
} from "idb";
import type { SongText } from "@/shared/api";

export type SongState = "synced" | "modified" | "new" | "deleted" | "conflict";

export type LocalSong = {
  path: string;
  baseSha: string | null;
  text: string;
  state: SongState;
  rev: number;
  remote?: SongText | null;
  updatedAt: number;
};

interface AccordsDb extends DBSchema {
  songs: { key: string; value: LocalSong };
}

export type Db = IDBPDatabase<AccordsDb>;
export type SongStore = IDBPObjectStore<
  AccordsDb,
  ["songs"],
  "songs",
  "readwrite"
>;

// Each version only adds to the one before, so a phone upgrades from any older version.
export async function openDb() {
  const db = await openDB<AccordsDb>("accords", 1, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) db.createObjectStore("songs", { keyPath: "path" });
    },
  });
  // Otherwise an open tab of this version would block a newer version's upgrade.
  db.onversionchange = () => db.close();
  return db;
}
