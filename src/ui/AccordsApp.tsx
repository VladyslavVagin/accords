"use client";

import { useEffect, useState } from "react";
import type { LocalSong } from "@/client/db";
import { readPrefs } from "@/client/prefs";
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
  const songs = useSongStore();
  const [status, run] = useSync(songs);
  const [list, setList] = useState<LocalSong[]>([]);
  const route = useRoute();
  const layout = useLayout();

  useEffect(() => {
    document.documentElement.dataset.theme = readPrefs().theme;
  }, []);

  useEffect(() => {
    songs?.list().then(setList, console.error);
  }, [songs, status]);

  if (!songs) return null;

  // The login takes the library's place, so a song open on stage stays in front.
  const library =
    status === "login" ? (
      <Login onLoggedIn={() => void run()} />
    ) : (
      <Library songs={list} />
    );
  const song = route.screen === "song" && (
    <Song
      key={route.path}
      songs={songs}
      path={route.path}
      onBack={layout === "one" ? back : undefined}
    />
  );

  if (layout === "one" || (status === "login" && !song)) {
    return <main className={styles.one}>{song || library}</main>;
  }
  return (
    <main className={styles.two}>
      {library}
      {song || <p className={styles.empty}>Choose a song.</p>}
    </main>
  );
}
