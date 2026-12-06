import { useEffect, useState } from "react";
import type { LocalSong } from "@/client/db";
import type { Repository } from "@/client/repository";
import { parseSongPath } from "@/domain/song-name";
import { useScreen } from "../hooks/useScreen";
import styles from "./screen.module.css";

type Props = { songs: Repository; path: string; onBack?: () => void };

export function Song({ songs, path, onBack }: Props) {
  // undefined while it loads, null when the song is not on this device.
  const [song, setSong] = useState<LocalSong | null>();
  const { title, artist } = parseSongPath(path);
  const heading = useScreen(`${title} – Accords`);

  useEffect(() => {
    let current = true;
    songs
      .get(path)
      .then((found) => current && setSong(found ?? null), console.error);
    return () => {
      current = false;
    };
  }, [songs, path]);

  return (
    <section className={styles.screen}>
      <header className={styles.header}>
        {onBack && (
          <button type="button" className={styles.back} onClick={onBack}>
            <span aria-hidden="true">‹</span> Back
          </button>
        )}
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {artist && <p className={styles.artist}>{artist}</p>}
      </header>
      {song === null && (
        <p className={styles.note}>This song is not on this device.</p>
      )}
      {song && <pre className={styles.sheet}>{song.text}</pre>}
    </section>
  );
}
