"use client";

import { useEffect, useState } from "react";
import type { LocalSong } from "@/client/db";
import { readPrefs } from "@/client/prefs";
import { parseSongPath } from "@/domain/song-name";
import styles from "./AccordsApp.module.css";
import { Toasts } from "./components/Toasts";
import { useLayout } from "./hooks/useLayout";
import { useSongStore, useSync } from "./hooks/useSongs";
import { back, useRoute } from "./router";
import { Library } from "./screens/Library";
import { Login } from "./screens/Login";
import { Song } from "./screens/Song";

export function AccordsApp() {
  return (
    <Toasts>
      <App />
    </Toasts>
  );
}

function App() {
  const { songs, closed, failed } = useSongStore();
  const { result, syncs, run } = useSync(closed ? undefined : songs);
  const [list, setList] = useState<LocalSong[]>([]);
  const route = useRoute();
  const layout = useLayout();

  useEffect(() => {
    document.documentElement.dataset.theme = readPrefs().theme;
  }, []);

  // The open song names the page, whatever shows beside it.
  useEffect(() => {
    document.title =
      route.screen === "song"
        ? `${parseSongPath(route.path).title} – Accords`
        : "Accords";
  }, [route]);

  useEffect(() => {
    songs?.list().then(setList, console.error);
  }, [songs, syncs]);

  if (failed) {
    return (
      <main className={styles.one}>
        <p className={styles.problem}>
          Accords cannot keep songs in this browser. Private browsing or a full
          disk can cause this.
        </p>
      </main>
    );
  }
  if (!songs) return null;

  // The login takes the library's place, so a song open on stage stays in front.
  // Once the store is closed, logging in cannot sync, and only Reload helps.
  const login = result === "login" && !closed;
  const library = login ? <Login onLoggedIn={run} /> : <Library songs={list} />;
  const song = route.screen === "song" && (
    <Song
      key={route.path}
      songs={songs}
      path={route.path}
      onBack={layout === "one" ? back : undefined}
    />
  );

  if (layout === "one" || (login && !song)) {
    return <main className={styles.one}>{song || library}</main>;
  }
  return (
    <main className={styles.two}>
      {library}
      {song || <p className={styles.empty}>Choose a song.</p>}
    </main>
  );
}
