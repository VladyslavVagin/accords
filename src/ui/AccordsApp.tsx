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
import { useNewVersion } from "./hooks/useNewVersion";
import { updatePrefs, usePrefs } from "./hooks/usePrefs";
import { useSongStore, useSync } from "./hooks/useSongs";
import { back, go, mayLeave, parseRoute, routeHref, useRoute } from "./router";
import { Editor } from "./screens/Editor";
import { Library } from "./screens/Library";
import { Login } from "./screens/Login";
import { NewSong } from "./screens/NewSong";
import { Settings } from "./screens/Settings";
import { Song } from "./screens/Song";

export function AccordsApp() {
  return (
    <Toasts>
      <App />
    </Toasts>
  );
}

const TITLES = {
  library: "Accords",
  new: "New song – Accords",
  settings: "Settings – Accords",
};

function App() {
  const { songs, closed, failed } = useSongStore();
  const { result, syncing, syncs, run } = useSync(closed ? undefined : songs);
  const [list, setList] = useState<LocalSong[]>([]);
  const route = useRoute();
  const layout = useLayout();
  const { theme } = usePrefs();
  useNewVersion();
  // Kept here, so the search stays while a song found is open.
  const [query, setQuery] = useState("");
  // The New song form, empty or from a song; a new id starts it again.
  const [draft, setDraft] = useState({ form: NEW_SONG, id: 0 });
  // Read once, for the screen it was kept for: one opened later, or in a tab already open, starts as asked.
  const [kept, setKept] = useState(readUnsaved);
  const keptAt =
    kept &&
    routeHref(
      kept.screen === "edit"
        ? { screen: "edit", path: kept.seen.path }
        : { screen: "new" },
    );
  // Shown once the songs are open; left, it is not shown again.
  if (keptAt && songs && routeHref(route) !== keptAt) setKept(null);

  // Once the screen open may be left: a form filled in is not replaced without asking.
  const startSong = (form: Draft) => {
    if (!mayLeave()) return;
    setKept(null);
    setDraft(({ id }) => ({ form, id: id + 1 }));
    go({ screen: "new" });
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // The app opens again where the text was typed. Opened at another address, it leaves the text
  // for the next start: a tab hidden meanwhile may still need it.
  useEffect(() => {
    if (keptAt && ["", "#/"].includes(location.hash)) {
      go(parseRoute(keptAt), { replace: true });
    }
  }, [keptAt]);

  // The open song names the page, whatever shows beside it, and goes first in the recent list.
  useEffect(() => {
    document.title =
      "path" in route
        ? `${parseSongPath(route.path).title} – Accords`
        : TITLES[route.screen];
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

  const closePane = () => go({ screen: "library" }, { replace: true });
  // Not back itself: a click would be taken for the address to go back to.
  const goBack = () => back();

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
      current={"path" in route ? route.path : undefined}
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
            onBack={layout === "one" ? goBack : undefined}
            onChanged={stored}
            onClose={layout === "one" ? goBack : closePane}
            onNew={startSong}
          />
        );
      case "edit":
        return (
          <Editor
            key={route.path}
            songs={songs}
            path={route.path}
            kept={kept?.screen === "edit" ? kept : null}
            onChanged={stored}
            onClose={() => back({ screen: "song", path: route.path })}
          />
        );
      case "settings":
        return (
          <Settings
            songs={songs}
            onBack={layout === "one" ? goBack : undefined}
            onClose={layout === "one" ? goBack : closePane}
            onDownload={closed ? undefined : () => run({ again: true })}
          />
        );
      case "new":
        return (
          <NewSong
            key={draft.id}
            songs={songs}
            draft={draft.form}
            kept={kept?.screen === "new" ? kept : null}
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
