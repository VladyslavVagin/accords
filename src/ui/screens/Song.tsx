import {
  type CSSProperties,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { LocalSong } from "@/client/db";
import { keepScreenOn } from "@/client/platform";
import {
  setSongPrefs,
  songPrefs,
  TEXT_SIZES,
  toggleFavorite,
} from "@/client/prefs";
import type { Repository } from "@/client/repository";
import {
  nextKey,
  playedKey,
  readMeta,
  stepsTo,
  transposeSong,
  withCapo,
  withTags,
} from "@/domain/meta";
import { type Draft, draftOf } from "@/domain/new-song";
import { parseSongPath } from "@/domain/song-name";
import { Menu } from "../components/Menu";
import { SheetView } from "../components/SheetView";
import { useToast } from "../components/Toasts";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { usePinchZoom } from "../hooks/usePinchZoom";
import { useShortcuts } from "../hooks/useShortcuts";
import { useWheelZoom } from "../hooks/useWheelZoom";
import { letKeyGo, updatePrefs, usePrefs } from "../hooks/usePrefs";
import { useScreen } from "../hooks/useScreen";
import { go } from "../router";
import styles from "./screen.module.css";

type Props = {
  songs: Repository;
  path: string;
  // Counts finished syncs, so a newer version pulled by one shows at once.
  syncs: number;
  onBack?: () => void;
  // After a change is stored on this device, so that it is uploaded.
  onChanged?: () => void;
  // Once the song is gone from this device by the user's choice.
  onClose?: () => void;
  // Opens the New song form filled in with a copy.
  onNew?: (draft: Draft) => void;
};

const SPEEDS = { min: 0.25, max: 3, step: 0.25 };
const KEY_SAVE_DELAY = 1000;
const FRETS = [null, 1, 2, 3, 4, 5, 6, 7, 8, 9];
// At 1× about a row every three seconds: a row is 1.3 text sizes tall.
const PIXELS_PER_SECOND = 0.4;

const clamp = ({ min, max }: typeof TEXT_SIZES, value: number) =>
  Math.min(max, Math.max(min, value));
const within = (range: typeof TEXT_SIZES, value: number) =>
  clamp(range, Math.round(value / range.step) * range.step);

export function Song({
  songs,
  path,
  syncs,
  onBack,
  onChanged,
  onClose,
  onNew,
}: Props) {
  // undefined while it loads, null when the song is not on this device.
  const [song, setSong] = useState<LocalSong | null>();
  const { title, artist } = parseSongPath(path);
  const heading = useScreen();
  const id = useId();
  const screen = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const tagsInput = useRef<HTMLInputElement>(null);
  const [editingTags, setEditingTags] = useState(false);
  const [savingTags, setSavingTags] = useState(false);
  const infoLine = useRef<HTMLButtonElement>(null);
  const frets = useRef<HTMLDivElement>(null);
  const [choosingCapo, setChoosingCapo] = useState(false);
  const [fitSize, setFitSize] = useState(Infinity);
  const toast = useToast();
  const prefs = usePrefs();
  const { key: chosenKey, scrollSpeed, fitWidth } = songPrefs(prefs, path);
  const steps = song && chosenKey ? stepsTo(song.text, chosenKey) : 0;
  const size = fitWidth ? clamp(TEXT_SIZES, fitSize) : prefs.textSize;
  const scroll = useAutoScroll(
    screen,
    scrollSpeed * size * PIXELS_PER_SECOND,
    // The speed buttons go when it stops, so focus on them moves to ▶ instead of the page.
    () => {
      if (bar.current?.contains(document.activeElement)) play.current?.focus();
    },
  );

  // A size set by hand ends Fit to width for this song.
  const setTextSize = (next: number) => {
    const textSize = within(TEXT_SIZES, next);
    if (!fitWidth && textSize === prefs.textSize) return;
    updatePrefs((prefs) => {
      const sized = { ...prefs, textSize };
      return fitWidth ? setSongPrefs(sized, path, { fitWidth: false }) : sized;
    });
  };
  usePinchZoom(sheet, size, setTextSize);
  useWheelZoom(sheet, (by) => setTextSize(size + by * TEXT_SIZES.step));
  useEffect(() => keepScreenOn(), []);

  const tags = song ? readMeta(song.text).meta.tags.join(", ") : "";
  useEffect(() => {
    if (editingTags) tagsInput.current?.focus();
  }, [editingTags]);
  // The tags field shows the tags it saves over, so it follows them when they change under it,
  // before the next paint or Save.
  useLayoutEffect(() => {
    if (tagsInput.current) tagsInput.current.value = tags;
  }, [tags]);

  useEffect(() => {
    let current = true;
    songs
      .get(path)
      .then((found) => current && setSong(found ?? null), console.error);
    return () => {
      current = false;
    };
  }, [songs, path, syncs]);

  const changeKey = (step: number) => {
    if (!song) return;
    updatePrefs((prefs) => {
      const key = nextKey(song.text, songPrefs(prefs, path).key, step);
      return setSongPrefs(prefs, path, { key });
    });
  };
  const changeSpeed = (step: number) =>
    updatePrefs((prefs) =>
      setSongPrefs(prefs, path, {
        scrollSpeed: within(
          SPEEDS,
          songPrefs(prefs, path).scrollSpeed + step * SPEEDS.step,
        ),
      }),
    );
  const favorite = prefs.favorites.includes(path);
  // E and Space only once the song shows, as their buttons do.
  const bigger = () => setTextSize(size + TEXT_SIZES.step);
  useShortcuts({
    "[": () => changeKey(-1),
    "]": () => changeKey(1),
    "-": () => setTextSize(size - TEXT_SIZES.step),
    "=": bigger,
    "+": bigger,
    " ": song ? scroll.toggle : undefined,
    e: song ? () => go({ screen: "edit", path }) : undefined,
    escape: onClose,
  });

  const closeTags = () => {
    setEditingTags(false);
    more.current?.focus();
  };

  // Capo: 0 is none; one past the frets shown presses none, so the focus goes to the first.
  const capo = (song && readMeta(song.text).meta.capo) || null;
  useEffect(() => {
    if (!choosingCapo) return;
    (
      frets.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      frets.current?.querySelector("button")
    )?.focus();
  }, [choosingCapo]);
  const closeCapo = () => {
    setChoosingCapo(false);
    infoLine.current?.focus();
  };

  // A change made here that this screen has not shown (another tab) is never saved over.
  // A version pulled since seen is not either: the upload ends in a conflict.
  const write = async (seen: LocalSong, text: string) => {
    try {
      const saved = await songs.save(path, text, seen);
      if (saved) {
        setSong(saved);
        onChanged?.();
      } else {
        toast("This song changed meanwhile. Nothing was saved.");
        setSong((await songs.get(path)) ?? null);
      }
      return saved;
    } catch (error) {
      console.error(error);
      toast("This song could not be saved.");
    }
  };
  // Key −/+ moves the chords on screen at once; a moment after the last press they are saved
  // into the song, so every device plays it in that key. A conflict keeps them waiting. The key
  // is kept, not the steps, so a version pulled or chosen meanwhile is moved to it, not past it.
  // The ref holds a second save off at once; the state lets the key go once a save ends,
  // whatever its end.
  const keyHeld = useRef(false);
  const [savingKey, setSavingKey] = useState(false);
  const saveKey = useEffectEvent(async () => {
    if (!song || !steps || song.state === "conflict" || keyHeld.current) return;
    keyHeld.current = true;
    setSavingKey(true);
    if (await write(song, transposeSong(song.text, steps))) {
      // Unless another was chosen meanwhile; let go here too, as a closed screen would keep it.
      updatePrefs((prefs) =>
        songPrefs(prefs, path).key === chosenKey
          ? setSongPrefs(prefs, path, { key: null })
          : prefs,
      );
    }
    keyHeld.current = false;
    setSavingKey(false);
  });
  useEffect(() => {
    const timer = setTimeout(saveKey, KEY_SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [song, steps]);
  // Leaving the song before then saves them at once.
  useEffect(() => () => void saveKey(), []);
  // Once the song is in the key, or in one it cannot be moved from to it, or gone, the key is let
  // go; not while a save is on its way, as the song shown is the one before it.
  useEffect(() => {
    if (song !== undefined && chosenKey && !steps && !savingKey) letKeyGo(path);
  }, [song, chosenKey, steps, savingKey, path]);
  // The frets close at the tap, so a second tap cannot save over the first.
  const chooseCapo = (current: LocalSong, fret: number | null) => {
    closeCapo();
    if (fret !== capo) void write(current, withCapo(current.text, fret));
  };
  const saveTags = async (current: LocalSong) => {
    setSavingTags(true);
    if (
      await write(current, withTags(current.text, tagsInput.current!.value))
    ) {
      closeTags();
    }
    setSavingTags(false);
  };
  // Keep mine or Use GitHub version; when another tab chose meanwhile, the song as it is now.
  const settle = async (
    choice: (path: string) => Promise<LocalSong | undefined>,
  ) => {
    try {
      const chosen = (await choice(path)) ?? (await songs.get(path));
      onChanged?.();
      if (!chosen) {
        letKeyGo(path);
        return onClose?.();
      }
      setSong(chosen);
      // The button that had the focus goes with the banner.
      heading.current?.focus();
    } catch (error) {
      console.error(error);
      toast("This song could not be changed.");
    }
  };
  // When GitHub deleted the song, the phone has its last copy.
  const takeGitHubVersion = (current: LocalSong) => {
    const lastCopy = `Delete “${title}” here too? This is the last copy.`;
    if (current.remote || confirm(lastCopy)) void settle(songs.useGitHub);
  };
  const remove = async (current: LocalSong) => {
    if (!confirm(`Delete “${title}”? It is deleted on GitHub too.`)) return;
    // A key waiting to be saved would bring the song back.
    keyHeld.current = true;
    try {
      if (await songs.remove(path, current)) {
        letKeyGo(path);
        onChanged?.();
        return onClose?.();
      }
      toast("This song changed meanwhile. Nothing was deleted.");
      setSong((await songs.get(path)) ?? null);
    } catch (error) {
      console.error(error);
      toast("This song could not be deleted.");
    }
    keyHeld.current = false;
  };

  return (
    <section
      ref={screen}
      className={`${styles.screen} ${styles.song}`}
      aria-labelledby={id}
      style={{ "--text-size": `${size}px` } as CSSProperties}
    >
      <header className={styles.header}>
        {onBack && (
          <button type="button" className={styles.back} onClick={onBack}>
            <span aria-hidden="true">‹</span> Back
          </button>
        )}
        <div className={styles.titleRow}>
          <h1 id={id} ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {song && (
            <button
              type="button"
              className={styles.icon}
              aria-label="Edit"
              onClick={() => go({ screen: "edit", path })}
            >
              ✎
            </button>
          )}
          <button
            type="button"
            className={styles.icon}
            aria-label="Favorite"
            aria-pressed={favorite}
            onClick={() => updatePrefs((prefs) => toggleFavorite(prefs, path))}
          >
            {favorite ? "★" : "☆"}
          </button>
          {song && (
            <Menu
              ref={more}
              label="More"
              className={styles.icon}
              items={[
                {
                  label: "Fit to width",
                  on: fitWidth,
                  run: () =>
                    updatePrefs((prefs) =>
                      setSongPrefs(prefs, path, { fitWidth: !fitWidth }),
                    ),
                },
                {
                  label: "Edit tags",
                  run: () => {
                    if (editingTags) return tagsInput.current?.focus();
                    setChoosingCapo(false);
                    setEditingTags(true);
                  },
                },
                {
                  label: "Duplicate",
                  run: () =>
                    onNew?.({
                      ...draftOf(path, transposeSong(song.text, steps)),
                      title: `${title} (2)`,
                    }),
                },
                // In a conflict a delete would drop only the phone's version.
                ...(song.state === "conflict"
                  ? []
                  : [{ label: "Delete", run: () => void remove(song) }]),
              ]}
            />
          )}
        </div>
        {artist && <p className={styles.artist}>{artist}</p>}
        {song && editingTags ? (
          <form
            className={styles.tags}
            onSubmit={(event) => {
              event.preventDefault();
              if (!savingTags) void saveTags(song);
            }}
          >
            <label>
              Tags
              <input
                ref={tagsInput}
                onKeyDown={(event) => {
                  if (event.key === "Escape") closeTags();
                }}
                autoCapitalize="none"
                defaultValue={tags}
              />
            </label>
            <button>Save</button>
            <button type="button" onClick={closeTags}>
              Cancel
            </button>
          </form>
        ) : (
          song && (
            <>
              <p className={styles.info} aria-live="polite">
                <button
                  ref={infoLine}
                  type="button"
                  aria-expanded={choosingCapo}
                  onClick={() =>
                    choosingCapo ? closeCapo() : setChoosingCapo(true)
                  }
                >
                  {info(song.text, steps)}
                </button>
              </p>
              {choosingCapo && (
                <div
                  ref={frets}
                  className={styles.frets}
                  role="group"
                  aria-label="Capo"
                >
                  {FRETS.map((fret) => (
                    <button
                      key={fret ?? 0}
                      type="button"
                      aria-pressed={fret === capo}
                      onClick={() => chooseCapo(song, fret)}
                      onKeyDown={(event) => {
                        if (event.key !== "Escape") return;
                        event.preventDefault();
                        closeCapo();
                      }}
                    >
                      {fret ?? "No capo"}
                    </button>
                  ))}
                </div>
              )}
            </>
          )
        )}
      </header>
      {song?.state === "conflict" && (
        <div className={styles.conflict}>
          <p role="alert">
            {song.remote
              ? "This song was changed on GitHub too."
              : "This song was deleted on GitHub."}
          </p>
          <button type="button" onClick={() => void settle(songs.keepMine)}>
            Keep mine
          </button>
          <button type="button" onClick={() => takeGitHubVersion(song)}>
            {song.remote ? "Use GitHub version" : "Delete here too"}
          </button>
        </div>
      )}
      {song === null && (
        <p className={styles.note}>This song is not on this device.</p>
      )}
      <div ref={sheet} className={styles.sheet}>
        {song && (
          <SheetView
            text={readMeta(song.text).body}
            steps={steps}
            onFit={setFitSize}
          />
        )}
      </div>
      {song && (
        <>
          <div
            ref={bar}
            className={styles.toolbar}
            role="group"
            aria-label="Song"
          >
            {scroll.running ? (
              <div className={styles.pair}>
                <button aria-label="Slower" onClick={() => changeSpeed(-1)}>
                  −
                </button>
                <span className={styles.speed} aria-live="polite">
                  {scrollSpeed}×
                </span>
                <button aria-label="Faster" onClick={() => changeSpeed(1)}>
                  +
                </button>
              </div>
            ) : (
              <>
                <div className={styles.pair}>
                  <button aria-label="Key down" onClick={() => changeKey(-1)}>
                    −
                  </button>
                  <span aria-hidden="true">Key</span>
                  <button aria-label="Key up" onClick={() => changeKey(1)}>
                    +
                  </button>
                </div>
                <div className={styles.pair}>
                  <button
                    aria-label="A− smaller text"
                    onClick={() => setTextSize(size - TEXT_SIZES.step)}
                  >
                    A−
                  </button>
                  <button
                    aria-label="A+ bigger text"
                    onClick={() => setTextSize(size + TEXT_SIZES.step)}
                  >
                    A+
                  </button>
                </div>
              </>
            )}
            <button
              ref={play}
              className={styles.play}
              aria-label="Auto-scroll"
              aria-pressed={scroll.running}
              onClick={scroll.toggle}
            >
              {scroll.running ? "■" : "▶"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function info(text: string, steps: number) {
  const { meta } = readMeta(text);
  const key = playedKey(text, steps);
  const from = steps ? ` (from ${playedKey(text, 0)})` : "";
  return [
    key && `Key ${key}${from}`,
    meta.capo ? `Capo ${meta.capo}` : "No capo",
    meta.tags.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}
