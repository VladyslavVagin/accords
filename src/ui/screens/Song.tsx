import { type CSSProperties, useEffect, useId, useState } from "react";
import type { LocalSong } from "@/client/db";
import { setSongPrefs, songPrefs, toggleFavorite } from "@/client/prefs";
import type { Repository } from "@/client/repository";
import { playedKey, readMeta } from "@/domain/meta";
import { parseSongPath } from "@/domain/song-name";
import { SheetView } from "../components/SheetView";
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

export function Song({ songs, path, syncs, onBack }: Props) {
  // undefined while it loads, null when the song is not on this device.
  const [song, setSong] = useState<LocalSong | null>();
  const { title, artist } = parseSongPath(path);
  const heading = useScreen();
  const id = useId();
  const prefs = usePrefs();
  const { transpose } = songPrefs(prefs, path);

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
  const changeSize = (step: number) =>
    updatePrefs((prefs) => ({
      ...prefs,
      textSize: Math.min(
        SIZES.max,
        Math.max(SIZES.min, prefs.textSize + step * SIZES.step),
      ),
    }));
  const favorite = prefs.favorites.includes(path);

  return (
    <section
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
      {song && (
        <>
          <SheetView text={readMeta(song.text).body} steps={transpose} />
          <div className={styles.toolbar} role="group" aria-label="Song">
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
                onClick={() => changeSize(-1)}
              >
                A−
              </button>
              <button aria-label="A+ bigger text" onClick={() => changeSize(1)}>
                A+
              </button>
            </div>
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
