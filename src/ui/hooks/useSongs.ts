import { useCallback, useEffect, useRef, useState } from "react";
import { type Db, openDb } from "@/client/db";
import { keepStorage } from "@/client/platform";
import { keysFromSteps } from "@/client/prefs";
import { type Repository, repository } from "@/client/repository";
import { type SyncResult, sync, syncWhenNeeded } from "@/client/sync-engine";
import { useToast } from "../components/Toasts";

// closed: a newer version took the store over or it could not be opened again; the songs on screen stay, nothing syncs.
type Store = { songs?: Repository; closed?: boolean; failed?: boolean };

export function useSongStore() {
  const toast = useToast();
  const [store, setStore] = useState<Store>({});

  useEffect(() => {
    let db: Db | undefined;
    let done = false;
    const offerReload = (text: string) => {
      setStore((store) => ({ ...store, closed: true }));
      toast(text, { label: "Reload", run: () => location.reload() });
    };
    const closed = () => offerReload("Accords was updated in another tab.");
    // A VersionError means this page is older than the store a newer version made.
    // Opening again after a lost connection can fail too; the songs on screen stay.
    const start = () =>
      open().catch((error: unknown) => {
        if ((error as Error).name === "VersionError") closed();
        else if (db) offerReload("Accords lost its connection to the songs.");
        else setStore({ failed: true });
      });
    async function open() {
      const opened = await openDb({ closed, lost: start });
      if (done) return opened.close();
      db = opened;
      const songs = repository(opened);
      await keysFromSteps(async (path) => (await songs.get(path))?.text).catch(
        console.error,
      );
      if (done) return;
      setStore({ songs });
    }
    void start();
    return () => {
      done = true;
      db?.close();
    };
  }, [toast]);

  return store;
}

// result is the last finished sync, so a sync running in the background changes no screen.
// syncing is only for showing it: syncs queue up behind each other, so several can be waiting.
export function useSync(songs: Repository | undefined) {
  const [result, setResult] = useState<SyncResult>();
  const [syncs, setSyncs] = useState(0);
  const [running, setRunning] = useState(0);
  const kept = useRef(false);

  const run = useCallback(
    async ({ again = false } = {}) => {
      if (!songs) return undefined;
      setRunning((count) => count + 1);
      const done = await sync(songs, { again }).catch((error: unknown) => {
        console.error(error);
        return "unavailable" as const;
      });
      setRunning((count) => count - 1);
      setResult(done);
      setSyncs((count) => count + 1);
      // Firefox asks the user about it, so only once the app has shown it works.
      if (done === "synced" && !kept.current) {
        kept.current = true;
        void keepStorage();
      }
      return done;
    },
    [songs],
  );

  useEffect(() => (songs ? syncWhenNeeded(run) : undefined), [songs, run]);

  return { result, syncing: running > 0, syncs, run };
}
