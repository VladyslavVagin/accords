import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import type { LocalSong } from "@/client/db";
import { keepScreenOn } from "@/client/platform";
import { setSongPrefs, songPrefs, toggleFavorite } from "@/client/prefs";
import type { Repository } from "@/client/repository";
import { playedKey, readMeta } from "@/domain/meta";
import { parseSongPath } from "@/domain/song-name";
import { SheetView } from "../components/SheetView";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { usePinchZoom } from "../hooks/usePinchZoom";
import { updatePrefs, usePrefs } from "../hooks/usePrefs";
import { useScreen } from "../hooks/useScreen";
import styles from "./screen.module.css";

type Props = {
  songs: Repository;
  path: string;
  // Counts finished syncs, so a newer version pulled by one shows at once.
  syncs: number;
  onBack?: () => void;
};

const SIZES = { min: 12, max: 36, step: 2 };
const SPEEDS = { min: 0.25, max: 3, step: 0.25 };
// At 1× about a row every three seconds: a row is 1.3 text sizes tall.
const PIXELS_PER_SECOND = 0.4;

const within = ({ min, max, step }: typeof SIZES, value: number) =>
  Math.min(max, Math.max(min, Math.round(value / step) * step));

export function Song({ songs, path, syncs, onBack }: Props) {
  // undefined while it loads, null when the song is not on this device.
  const [song, setSong] = useState<LocalSong | null>();
  const { title, artist } = parseSongPath(path);
  const heading = useScreen();
  const id = useId();
  const screen = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const prefs = usePrefs();
  const { transpose, scrollSpeed } = songPrefs(prefs, path);
  const scroll = useAutoScroll(
    screen,
    scrollSpeed * prefs.textSize * PIXELS_PER_SECOND,
    // The speed buttons go when it stops, so focus on them moves to ▶ instead of the page.
    () => {
      if (bar.current?.contains(document.activeElement)) play.current?.focus();
    },
  );

  const setTextSize = (size: number) => {
    if (within(SIZES, size) === prefs.textSize) return;
    updatePrefs((prefs) => ({ ...prefs, textSize: within(SIZES, size) }));
  };
  usePinchZoom(sheet, prefs.textSize, setTextSize);
  useEffect(() => keepScreenOn(), []);

  useEffect(() => {
    let current = true;
    songs
      .get(path)
      .then((found) => current && setSong(found ?? null), console.error);
    return () => {
      current = false;
    };
  }, [songs, path, syncs]);

  const changeKey = (step: number) =>
    updatePrefs((prefs) =>
      setSongPrefs(prefs, path, {
        transpose: (songPrefs(prefs, path).transpose + step + 12) % 12,
      }),
    );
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

  return (
    <section
      ref={screen}
      className={`${styles.screen} ${styles.song}`}
      aria-labelledby={id}
      style={{ "--text-size": `${prefs.textSize}px` } as CSSProperties}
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
          <button
            type="button"
            className={styles.star}
            aria-label="Favorite"
            aria-pressed={favorite}
            onClick={() => updatePrefs((prefs) => toggleFavorite(prefs, path))}
          >
            {favorite ? "★" : "☆"}
          </button>
        </div>
        {artist && <p className={styles.artist}>{artist}</p>}
        {song && (
          <p className={styles.info} aria-live="polite">
            {info(song.text, transpose)}
          </p>
        )}
      </header>
      {song === null && (
        <p className={styles.note}>This song is not on this device.</p>
      )}
      <div ref={sheet} className={styles.sheet}>
        {song && (
          <SheetView text={readMeta(song.text).body} steps={transpose} />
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
                    onClick={() => setTextSize(prefs.textSize - SIZES.step)}
                  >
                    A−
                  </button>
                  <button
                    aria-label="A+ bigger text"
                    onClick={() => setTextSize(prefs.textSize + SIZES.step)}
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
    meta.capo && `Capo ${meta.capo}`,
    meta.tags.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}
