import type { LocalSong } from "@/client/db";
import { parseSongPath } from "@/domain/song-name";
import { Link } from "../components/Link";
import { useScreen } from "../hooks/useScreen";
import styles from "./screen.module.css";

export function Library({ songs }: { songs: LocalSong[] }) {
  const heading = useScreen("Accords");
  const named = songs
    .map(({ path }) => ({ path, ...parseSongPath(path) }))
    .sort((a, b) => a.title.localeCompare(b.title));

  return (
    <section className={styles.screen}>
      <header className={styles.header}>
        <h1 ref={heading} tabIndex={-1}>
          Songs
        </h1>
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
