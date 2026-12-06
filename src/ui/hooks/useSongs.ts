import { useCallback, useEffect, useRef, useState } from "react";
import { type Db, openDb } from "@/client/db";
import { keepStorage } from "@/client/platform";
import { type Repository, repository } from "@/client/repository";
import { type SyncResult, sync, syncWhenNeeded } from "@/client/sync-engine";
import { useToast } from "../components/Toasts";

export function useSongStore() {
  const toast = useToast();
  const [songs, setSongs] = useState<Repository>();

  useEffect(() => {
    let db: Db | undefined;
    let done = false;
    const start = () =>
      open().catch(() =>
        toast("This browser does not let Accords keep songs."),
      );
    async function open() {
      const opened = await openDb({
        closed: () =>
          toast("Accords was updated in another tab.", {
            label: "Reload",
            run: () => location.reload(),
          }),
        lost: start,
      });
      if (done) return opened.close();
      db = opened;
      setSongs(repository(opened));
    }
    void start();
    return () => {
      done = true;
      db?.close();
    };
  }, [toast]);

  return songs;
}

export function useSync(songs: Repository | undefined) {
  const [status, setStatus] = useState<SyncResult | "syncing">("syncing");
  const kept = useRef(false);

  const run = useCallback(async () => {
    if (!songs) return;
    setStatus("syncing");
    const result = await sync(songs).catch((error: unknown) => {
      console.error(error);
      return "unavailable" as const;
    });
    setStatus(result);
    // Firefox asks the user about it, so only once the app has shown it works.
    if (result === "synced" && !kept.current) {
      kept.current = true;
      void keepStorage();
    }
  }, [songs]);

  useEffect(() => (songs ? syncWhenNeeded(run) : undefined), [songs, run]);

  return [status, run] as const;
}
