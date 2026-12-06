import type { LocalSong } from "@/client/db";
import { parseSongPath } from "@/domain/song-name";
import { Link } from "../components/Link";
import styles from "./screen.module.css";

export function Library({ songs }: { songs: LocalSong[] }) {
  const named = songs
    .map(({ path }) => ({ path, ...parseSongPath(path) }))
    .sort((a, b) => a.title.localeCompare(b.title));

  return (
    <section className={styles.screen}>
      <header className={styles.header}>
        <h1>Songs</h1>
      </header>
      {named.length === 0 ? (
        <p className={styles.note}>No songs yet.</p>
      ) : (
        <ul className={styles.list}>
          {named.map(({ path, title, artist }) => (
            <li key={path}>
              <Link to={{ screen: "song", path }}>
                {title}
                {artist && <span className={styles.artist}>{artist}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
