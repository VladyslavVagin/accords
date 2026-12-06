import { useCallback, useEffect, useRef, useState } from "react";
import { type Db, openDb } from "@/client/db";
import { keepStorage } from "@/client/platform";
import { type Repository, repository } from "@/client/repository";
import { type SyncResult, sync, syncWhenNeeded } from "@/client/sync-engine";
import { useToast } from "../components/Toasts";

// closed: a newer version took the store over, so the songs on screen stay but nothing syncs.
type Store = { songs?: Repository; closed?: boolean; failed?: boolean };

export function useSongStore() {
  const toast = useToast();
  const [store, setStore] = useState<Store>({});

  useEffect(() => {
    let db: Db | undefined;
    let done = false;
    const closed = () => {
      setStore((store) => ({ ...store, closed: true }));
      toast("Accords was updated in another tab.", {
        label: "Reload",
        run: () => location.reload(),
      });
    };
    // A VersionError means this page is older than the store a newer version made.
    const start = () =>
      open().catch((error: unknown) =>
        (error as Error).name === "VersionError"
          ? closed()
          : setStore({ failed: true }),
      );
    async function open() {
      const opened = await openDb({ closed, lost: start });
      if (done) return opened.close();
      db = opened;
      setStore({ songs: repository(opened) });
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
export function useSync(songs: Repository | undefined) {
  const [result, setResult] = useState<SyncResult>();
  const [syncs, setSyncs] = useState(0);
  const kept = useRef(false);

  const run = useCallback(async () => {
    if (!songs) return;
    const done = await sync(songs).catch((error: unknown) => {
      console.error(error);
      return "unavailable" as const;
    });
    setResult(done);
    setSyncs((count) => count + 1);
    // Firefox asks the user about it, so only once the app has shown it works.
    if (done === "synced" && !kept.current) {
      kept.current = true;
      void keepStorage();
    }
  }, [songs]);

  useEffect(() => (songs ? syncWhenNeeded(run) : undefined), [songs, run]);

  return { result, syncs, run };
}
