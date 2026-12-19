"use client";

import { useEffect, useState } from "react";
import type { LocalSong } from "@/client/db";
import type { Repository } from "@/client/repository";
import { opened } from "@/client/prefs";
import { readUnsaved } from "@/client/unsaved";
import { type Draft, NEW_SONG } from "@/domain/new-song";
import { parseSongPath } from "@/domain/song-name";
import styles from "./AccordsApp.module.css";
import { Toasts } from "./components/Toasts";
import { useLayout } from "./hooks/useLayout";
import { updatePrefs, usePrefs } from "./hooks/usePrefs";
import { useSongStore, useSync } from "./hooks/useSongs";
import { back, go, mayLeave, useRoute } from "./router";
import { Editor } from "./screens/Editor";
import { Library } from "./screens/Library";
import { Login } from "./screens/Login";
import { NewSong } from "./screens/NewSong";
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
  const { result, syncing, syncs, run } = useSync(closed ? undefined : songs);
  const [list, setList] = useState<LocalSong[]>([]);
  const route = useRoute();
  const layout = useLayout();
  const { theme } = usePrefs();
  // Kept here, so the search stays while a song found is open.
  const [query, setQuery] = useState("");
  // The New song form, empty or from a song; a new id starts it again.
  const [draft, setDraft] = useState({ form: NEW_SONG, id: 0 });

  // Once the screen open may be left: a form filled in is not replaced without asking.
  const startSong = (form: Draft) => {
    if (!mayLeave()) return;
    setDraft(({ id }) => ({ form, id: id + 1 }));
    go({ screen: "new" });
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // An iPhone may close the app in the background: it opens again where the text was typed.
  useEffect(() => {
    const kept = readUnsaved();
    if (!kept) return;
    go(
      kept.screen === "edit"
        ? { screen: "edit", path: kept.seen.path }
        : { screen: "new" },
      { replace: true },
    );
  }, []);

  // The open song names the page, whatever shows beside it, and goes first in the recent list.
  useEffect(() => {
    document.title =
      "path" in route
        ? `${parseSongPath(route.path).title} – Accords`
        : route.screen === "new"
          ? "New song – Accords"
          : "Accords";
    if (route.screen === "song") {
      updatePrefs((prefs) => opened(prefs, route.path));
    }
  }, [route]);

  // A change stored here shows in the list at once, not only when the sync it starts ends.
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    songs?.list().then(setList, console.error);
  }, [songs, syncs, changes]);

  // Two panes keep the library, so its title takes the focus from a screen closed beside it.
  useEffect(() => {
    if (
      route.screen === "library" &&
      document.activeElement === document.body
    ) {
      document.querySelector<HTMLElement>("main h1")?.focus();
    }
  }, [route.screen]);

  const closeSong = () => go({ screen: "library" }, { replace: true });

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
  const library = login ? (
    <Login onLoggedIn={run} />
  ) : (
    <Library
      songs={list}
      status={closed ? "stopped" : syncing ? "syncing" : result}
      onRefresh={closed ? undefined : () => void run()}
      query={query}
      onQuery={setQuery}
      onNew={startSong}
    />
  );
  const stored = () => {
    setChanges((count) => count + 1);
    void run();
  };
  // Beside the library on a desktop, in its place on a phone.
  function pane(songs: Repository) {
    switch (route.screen) {
      case "song":
        return (
          <Song
            key={route.path}
            songs={songs}
            path={route.path}
            syncs={syncs}
            onBack={layout === "one" ? back : undefined}
            onChanged={stored}
            onClose={layout === "one" ? back : closeSong}
            onNew={startSong}
          />
        );
      case "edit":
        return (
          <Editor
            key={route.path}
            songs={songs}
            path={route.path}
            onChanged={stored}
            onClose={() => back({ screen: "song", path: route.path })}
          />
        );
      case "new":
        return (
          <NewSong
            key={draft.id}
            songs={songs}
            draft={draft.form}
            onClose={() => back()}
            onChanged={stored}
            onSaved={(path) => go({ screen: "song", path }, { replace: true })}
          />
        );
    }
  }
  const song = pane(songs);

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
