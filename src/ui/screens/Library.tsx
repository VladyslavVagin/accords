import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from "react";
import type { LocalSong } from "@/client/db";
import type { Hit } from "@/client/search-index";
import type { SyncResult } from "@/client/sync-engine";
import {
  type Facet,
  type Facts,
  filtering,
  NO_FILTERS,
  options,
  passes,
  songFacts,
} from "@/domain/filters";
import { arrange, type Sort } from "@/domain/library";
import { type Draft, draftOf, NEW_SONG } from "@/domain/new-song";
import { marks } from "@/domain/search-text";
import { parseSongPath } from "@/domain/song-name";
import { decodeText } from "@/shared/text";
import { FilterSheet } from "../components/FilterSheet";
import { Link } from "../components/Link";
import { Menu } from "../components/Menu";
import { useToast } from "../components/Toasts";
import { updatePrefs, usePrefs } from "../hooks/usePrefs";
import { useScreen } from "../hooks/useScreen";
import { useSearch } from "../hooks/useSearch";
import { useShortcuts } from "../hooks/useShortcuts";
import styles from "./screen.module.css";

// stopped: the store was closed, so only a reload syncs again.
export type SyncStatus = SyncResult | "syncing" | "stopped" | undefined;

type Props = {
  songs: LocalSong[];
  status: SyncStatus;
  onRefresh?: () => void;
  query: string;
  onQuery: (query: string) => void;
  // Opens the New song form, empty or filled in from a file.
  onNew?: (draft: Draft) => void;
  // The song open beside the list, marked in it.
  current?: string;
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
  settings: "Check the app's GitHub settings",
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
  current?: string;
  showArtist: boolean;
  terms?: string[];
  line?: string | null;
};

function Item({ song, current, showArtist, terms = [], line }: ItemProps) {
  const { title, artist } = parseSongPath(song.path);
  return (
    <Link
      to={{ screen: "song", path: song.path }}
      current={song.path === current}
    >
      <span className={styles.title}>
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
const Hits = memo(function Hits({
  hits,
  current,
}: {
  hits: Hit[];
  current?: string;
}) {
  return (
    <ul className={styles.list}>
      {hits.map(({ song, terms, line }) => (
        <li key={song.path}>
          <Item
            song={song}
            current={current}
            showArtist
            terms={terms}
            line={line}
          />
        </li>
      ))}
    </ul>
  );
});

type GroupsProps = {
  songs: LocalSong[];
  sort: Sort;
  recent: string[];
  current?: string;
};

const Groups = memo(function Groups({
  songs,
  sort,
  recent,
  current,
}: GroupsProps) {
  return arrange(songs, sort, recent).map(({ label, songs }) => (
    <section key={label}>
      {(label || sort === "artist") && (
        <h2 className={styles.group}>{label || "No artist"}</h2>
      )}
      <ul className={styles.list}>
        {songs.map((song) => (
          <li key={song.path}>
            <Item
              song={song}
              current={current}
              showArtist={sort !== "artist"}
            />
          </li>
        ))}
      </ul>
    </section>
  ));
});

// A screen reader says the name alone, as on the song's own star.
const CHIPS: ["favorites" | "recent" | "unsynced", ReactNode][] = [
  [
    "favorites",
    <>
      <span aria-hidden="true">★</span> Favorites
    </>,
  ],
  ["recent", "Recent"],
  ["unsynced", "Not uploaded"],
];

const PICKERS: Record<Facet, string> = {
  artists: "Artist",
  keys: "Key",
  tags: "Tags",
};

// The chip tells what is chosen: one by its name, more by their number.
function picked(facet: Facet, values: string[]) {
  const label = PICKERS[facet];
  if (values.length > 1) return `${label}: ${values.length}`;
  return values[0] ? `${label}: ${values[0]}` : label;
}

type Known = { text: string; facts: ReturnType<typeof songFacts> };

// Kept, so a sync or a Back from a song reads only the songs whose text changed. Each
// list replaces it, so a song gone is gone from it too, and only the latest texts stay.
let known = new Map<string, Known>();
function readFacts(songs: LocalSong[]) {
  known = new Map(
    songs.map((song) => {
      const seen = known.get(song.path);
      const facts =
        seen?.text === song.text ? seen.facts : songFacts(song.path, song.text);
      return [song.path, { text: song.text, facts }];
    }),
  );
  return known;
}

const toggled = (values: string[], value: string) =>
  values.includes(value)
    ? values.filter((other) => other !== value)
    : [...values, value];

// A song is at most 256 KB: a file far larger is not one, and reading it would only hold up the phone.
const LARGEST_FILE = 1024 * 1024;

export function Library({
  songs,
  status,
  onRefresh,
  query,
  onQuery,
  onNew,
  current,
}: Props) {
  const heading = useScreen();
  const box = useRef<HTMLInputElement>(null);
  const firstChip = useRef<HTMLButtonElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const find = () => {
    box.current?.focus();
    box.current?.select();
  };
  useShortcuts({ "/": find, "mod+k": find });

  // ↑ ↓ move from the search box down the songs listed, and back.
  function move(event: KeyboardEvent<HTMLElement>) {
    const step =
      event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    const stops = [
      box.current,
      ...event.currentTarget.querySelectorAll("li a"),
    ];
    const at = stops.indexOf(event.target as HTMLElement);
    if (!step || at === -1) return;
    event.preventDefault();
    (stops[at + step] as HTMLElement | undefined)?.focus();
  }

  // A song from a PC: its name gives the artist and title, its bytes may be in an old encoding.
  const importFile = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0];
    // So the same file can be chosen again.
    input.value = "";
    if (!chosen) return;
    if (chosen.size > LARGEST_FILE) {
      return toast("This file is too large for a song.");
    }
    try {
      const text = decodeText(new Uint8Array(await chosen.arrayBuffer()));
      onNew?.(draftOf(chosen.name, text));
    } catch (error) {
      console.error(error);
      toast("This file could not be read.");
    }
  };
  const opener = useRef<HTMLButtonElement>(null);
  const { sort, recent, favorites, filters } = usePrefs();
  const [sheet, setSheet] = useState<Facet | null>(null);
  const found = useSearch(songs, query);
  const read = useMemo(() => readFacts(songs), [songs]);
  const factsOf = useMemo(() => {
    const starred = new Set(favorites);
    const opened = new Set(recent);
    return (song: LocalSong): Facts => ({
      ...read.get(song.path)!.facts,
      favorite: starred.has(song.path),
      recent: opened.has(song.path),
      unsynced: song.state !== "synced",
    });
  }, [read, favorites, recent]);
  const pass = useMemo(
    () => (song: LocalSong) => passes(factsOf(song), filters),
    [factsOf, filters],
  );
  const on = filtering(filters);
  const shown = useMemo(
    () => (on ? songs.filter(pass) : songs),
    [songs, pass, on],
  );
  const hits = useMemo(
    () => (on ? (found?.filter((hit) => pass(hit.song)) ?? null) : found),
    [found, pass, on],
  );
  // The songs left by the search or the filters; null while all of them show.
  const left = songs.length > 0 ? (hits ?? (on ? shown : null)) : null;
  const setFilters = (change: Partial<typeof filters>) =>
    updatePrefs((prefs) => ({
      ...prefs,
      filters: { ...prefs.filters, ...change },
    }));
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
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the keys of its search box and links
    <section className={styles.screen} onKeyDown={move}>
      <header className={`${styles.header} ${styles.counted}`}>
        <h1 ref={heading} tabIndex={-1}>
          Songs
        </h1>
        <p className={styles.count} role="status">
          {left
            ? `${left.length} of ${count(songs.length)}`
            : count(songs.length)}
        </p>
        {on && (
          <button
            className={styles.clear}
            onClick={() => {
              setFilters(NO_FILTERS);
              // The button goes, so the focus moves on to the filters.
              firstChip.current?.focus();
            }}
          >
            Clear filters
          </button>
        )}
        <div className={styles.add}>
          <Menu
            ref={add}
            label="Add song"
            symbol="+"
            className={styles.icon}
            items={[
              { label: "New song", run: () => onNew?.(NEW_SONG) },
              { label: "Import .txt", run: () => file.current?.click() },
            ]}
          />
          <input
            ref={file}
            type="file"
            accept=".txt,text/plain"
            hidden
            onChange={(event) => void importFile(event.currentTarget)}
          />
        </div>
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
        {query && (
          <button
            type="button"
            className={styles.clearSearch}
            aria-label="Clear search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onQuery("");
              box.current?.focus();
            }}
          >
            ×
          </button>
        )}
      </form>
      <div className={styles.chips} role="group" aria-label="Filters">
        {CHIPS.map(([name, label], i) => (
          <button
            key={name}
            ref={i === 0 ? firstChip : undefined}
            aria-pressed={filters[name]}
            onClick={() => setFilters({ [name]: !filters[name] })}
          >
            {label}
          </button>
        ))}
        {(Object.keys(PICKERS) as Facet[]).map((facet) => (
          <button
            key={facet}
            aria-haspopup="dialog"
            className={filters[facet].length ? styles.chosen : undefined}
            onClick={(event) => {
              opener.current = event.currentTarget;
              setSheet(facet);
            }}
          >
            {picked(facet, filters[facet])}
          </button>
        ))}
      </div>
      {sheet && (
        <FilterSheet
          title={PICKERS[sheet]}
          options={options(
            (found?.map((hit) => hit.song) ?? songs).map(factsOf),
            filters,
            sheet,
          )}
          chosen={filters[sheet]}
          onToggle={(value) =>
            setFilters({ [sheet]: toggled(filters[sheet], value) })
          }
          onClose={() => {
            setSheet(null);
            // Safari does not focus a chip tapped, so the browser has none to give it back to.
            opener.current?.focus();
          }}
        />
      )}
      <div className={styles.tools}>
        <p className={styles.sync} data-testid="sync" aria-live="polite">
          {sync}
        </p>
        {onRefresh && <button onClick={onRefresh}>Refresh</button>}
        <Link to={{ screen: "settings" }}>Settings</Link>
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
      {left?.length === 0 && <p className={styles.note}>No songs found.</p>}
      {hits ? (
        hits.length > 0 && <Hits hits={hits} current={current} />
      ) : (
        <Groups songs={shown} sort={sort} recent={recent} current={current} />
      )}
    </section>
  );
}
