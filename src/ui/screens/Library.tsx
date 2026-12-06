import type { LocalSong } from "@/client/db";
import type { SyncResult } from "@/client/sync-engine";
import { arrange, type Sort } from "@/domain/library";
import { Link } from "../components/Link";
import { updatePrefs, usePrefs } from "../hooks/usePrefs";
import { useScreen } from "../hooks/useScreen";
import styles from "./screen.module.css";

// stopped: the store was closed, so only a reload syncs again.
export type SyncStatus = SyncResult | "syncing" | "stopped" | undefined;

type Props = {
  songs: LocalSong[];
  status: SyncStatus;
  onRefresh?: () => void;
};

const SORTS: Record<Sort, string> = {
  title: "Title",
  artist: "Artist",
  recent: "Recently opened",
};

const STATUS: Record<NonNullable<SyncStatus>, string> = {
  syncing: "Syncing…",
  synced: "Synced",
  offline: "Offline",
  unavailable: "GitHub is not answering",
  login: "Log in to sync",
  stopped: "Reload to sync",
};

const waiting = (song: LocalSong) =>
  song.state === "new" || song.state === "modified";

const badge = (song: LocalSong) =>
  waiting(song)
    ? "Not uploaded"
    : song.state === "conflict"
      ? "Conflict"
      : null;

const count = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

export function Library({ songs, status, onRefresh }: Props) {
  const heading = useScreen();
  const { sort, recent } = usePrefs();
  const groups = arrange(songs, sort, recent);
  const unsent = songs.filter(waiting).length;
  const conflicts = songs.filter((song) => song.state === "conflict").length;
  const sync = [
    status && STATUS[status],
    unsent > 0 && `${count(unsent)} not uploaded`,
    conflicts > 0 &&
      `${conflicts} ${conflicts === 1 ? "conflict" : "conflicts"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className={styles.screen}>
      <header className={styles.header}>
        <h1 ref={heading} tabIndex={-1}>
          Songs
        </h1>
        <p className={styles.count}>{count(songs.length)}</p>
      </header>
      <div className={styles.tools}>
        <p className={styles.sync} data-testid="sync" aria-live="polite">
          {sync}
        </p>
        {onRefresh && <button onClick={onRefresh}>Refresh</button>}
        <label className={styles.sort}>
          Sort{" "}
          <select
            value={sort}
            onChange={(event) =>
              updatePrefs((prefs) => ({
                ...prefs,
                sort: event.target.value as Sort,
              }))
            }
          >
            {Object.entries(SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {songs.length === 0 && <p className={styles.note}>No songs yet.</p>}
      {groups.map(({ label, songs }) => (
        <section key={label}>
          {(label || sort === "artist") && (
            <h2 className={styles.group}>{label || "No artist"}</h2>
          )}
          <ul className={styles.list}>
            {songs.map((song) => (
              <li key={song.path}>
                <Link to={{ screen: "song", path: song.path }}>
                  <span>{song.title}</span>
                  {song.artist && sort !== "artist" && (
                    <span className={styles.artist}>{song.artist}</span>
                  )}
                  {badge(song) && (
                    <span className={styles.badge}>{badge(song)}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
