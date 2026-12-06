import { memo, useMemo, useRef } from "react";
import type { LocalSong } from "@/client/db";
import type { Hit } from "@/client/search-index";
import type { SyncResult } from "@/client/sync-engine";
import { arrange, type Group, type Sort } from "@/domain/library";
import { marks } from "@/domain/search-text";
import { parseSongPath } from "@/domain/song-name";
import { Link } from "../components/Link";
import { updatePrefs, usePrefs } from "../hooks/usePrefs";
import { useScreen } from "../hooks/useScreen";
import { useSearch } from "../hooks/useSearch";
import styles from "./screen.module.css";

// stopped: the store was closed, so only a reload syncs again.
export type SyncStatus = SyncResult | "syncing" | "stopped" | undefined;

type Props = {
  songs: LocalSong[];
  status: SyncStatus;
  onRefresh?: () => void;
  query: string;
  onQuery: (query: string) => void;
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

function Marked({ text, terms }: { text: string; terms: string[] }) {
  return marks(text, terms).map((piece, i) =>
    piece.found ? <mark key={i}>{piece.text}</mark> : piece.text,
  );
}

type ItemProps = {
  song: LocalSong;
  showArtist: boolean;
  terms?: string[];
  line?: string | null;
};

function Item({ song, showArtist, terms = [], line }: ItemProps) {
  const { title, artist } = parseSongPath(song.path);
  return (
    <Link to={{ screen: "song", path: song.path }}>
      <span>
        <Marked text={title} terms={terms} />
      </span>
      {artist && showArtist && (
        <span className={styles.artist}>
          <Marked text={artist} terms={terms} />
        </span>
      )}
      {line && (
        <span className={styles.line}>
          <Marked text={line} terms={terms} />
        </span>
      )}
      {badge(song) && <span className={styles.badge}>{badge(song)}</span>}
    </Link>
  );
}

// The lists are memoized, so a letter typed shows in the box at once, and the list renders only
// with the songs found for it.
const Hits = memo(function Hits({ hits }: { hits: Hit[] }) {
  return (
    <ul className={styles.list}>
      {hits.map(({ song, terms, line }) => (
        <li key={song.path}>
          <Item song={song} showArtist terms={terms} line={line} />
        </li>
      ))}
    </ul>
  );
});

type GroupsProps = { groups: Group<LocalSong>[]; sort: Sort };

const Groups = memo(function Groups({ groups, sort }: GroupsProps) {
  return groups.map(({ label, songs }) => (
    <section key={label}>
      {(label || sort === "artist") && (
        <h2 className={styles.group}>{label || "No artist"}</h2>
      )}
      <ul className={styles.list}>
        {songs.map((song) => (
          <li key={song.path}>
            <Item song={song} showArtist={sort !== "artist"} />
          </li>
        ))}
      </ul>
    </section>
  ));
});

export function Library({ songs, status, onRefresh, query, onQuery }: Props) {
  const heading = useScreen();
  const box = useRef<HTMLInputElement>(null);
  const { sort, recent } = usePrefs();
  const hits = useSearch(songs, query);
  const groups = useMemo(
    () => arrange(songs, sort, recent),
    [songs, sort, recent],
  );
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
        <p className={styles.count} role="status">
          {hits
            ? `${hits.length} of ${count(songs.length)}`
            : count(songs.length)}
        </p>
      </header>
      <form
        role="search"
        className={styles.search}
        onSubmit={(event) => {
          event.preventDefault();
          // On a touch screen the keyboard goes, so the results show in full.
          if (matchMedia("(pointer: coarse)").matches) box.current?.blur();
        }}
      >
        <input
          ref={box}
          type="search"
          aria-label="Search songs"
          placeholder="Search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </form>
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
      {hits?.length === 0 && songs.length > 0 && (
        <p className={styles.note}>No songs found.</p>
      )}
      {hits ? (
        hits.length > 0 && <Hits hits={hits} />
      ) : (
        <Groups groups={groups} sort={sort} />
      )}
    </section>
  );
}
