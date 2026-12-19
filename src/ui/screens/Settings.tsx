import { useId, useState } from "react";
import { ApiError, logout } from "@/client/api-client";
import { type Prefs, TEXT_SIZES } from "@/client/prefs";
import type { Repository } from "@/client/repository";
import { forgetAll, type SyncResult } from "@/client/sync-engine";
import { useToast } from "../components/Toasts";
import { updatePrefs, usePrefs } from "../hooks/usePrefs";
import { useScreen } from "../hooks/useScreen";
import { useShortcuts } from "../hooks/useShortcuts";
import styles from "./screen.module.css";

type Props = {
  songs: Repository;
  onBack?: () => void;
  onClose?: () => void;
  // None while the songs cannot sync (the store was closed).
  onDownload?: () => Promise<SyncResult | undefined>;
};

const THEMES: [Prefs["theme"], string][] = [
  ["auto", "Like the device"],
  ["light", "Light"],
  ["dark", "Dark"],
];

const DOWNLOAD: Record<SyncResult | "running", string> = {
  running: "Downloading…",
  synced: "Every song was downloaded again.",
  offline: "Offline: nothing was downloaded.",
  unavailable: "GitHub is not answering: nothing was downloaded.",
  settings: "Check the app's GitHub settings: nothing was downloaded.",
  login: "Log in first: nothing was downloaded.",
};

const changes = (count: number) =>
  count === 1 ? "1 change" : `${count} changes`;

export function Settings({ songs, onBack, onClose, onDownload }: Props) {
  const { theme, textSize } = usePrefs();
  const heading = useScreen();
  const id = useId();
  const toast = useToast();
  const [download, setDownload] = useState<SyncResult | "running">();
  const [leaving, setLeaving] = useState(false);
  useShortcuts({ escape: onClose });

  const sizeBy = (step: number) =>
    updatePrefs((prefs) => ({
      ...prefs,
      textSize: prefs.textSize + step,
    }));

  async function downloadAgain(run: NonNullable<typeof onDownload>) {
    setDownload("running");
    setDownload(await run());
  }

  // A device logged out keeps nothing: on a borrowed one, the songs would stay readable.
  async function logOut() {
    setLeaving(true);
    if (await leave()) return location.replace("/");
    setLeaving(false);
  }

  async function leave() {
    let waiting;
    try {
      waiting = (await songs.all()).filter(
        (song) => song.state !== "synced",
      ).length;
    } catch (error) {
      console.error(error);
      toast(
        "The songs on this device cannot be read now. Reload and try again.",
      );
      return false;
    }
    const lost = waiting
      ? ` ${changes(waiting)} not sent to GitHub yet will be lost.`
      : "";
    const asked =
      "Log out and remove the songs, favorites and settings from this device?";
    if (!confirm(asked + lost)) return false;
    try {
      await logout();
    } catch (error) {
      // 401: the session had ended already, e.g. after the password changed.
      if (!(error instanceof ApiError && error.status === 401)) {
        toast(`Not logged out: ${(error as Error).message}`);
        return false;
      }
    }
    try {
      await forgetAll(songs);
      return true;
    } catch (error) {
      console.error(error);
      toast(
        "Logged out, but the songs could not be removed from this device. Reload and try again.",
      );
      return false;
    } finally {
      // After the wait, so nothing set meanwhile stays.
      try {
        localStorage.clear();
      } catch (error) {
        console.error(error);
      }
    }
  }

  return (
    <section
      className={`${styles.screen} ${styles.settings}`}
      aria-labelledby={id}
    >
      <header className={styles.header}>
        {onBack && (
          <button type="button" className={styles.back} onClick={onBack}>
            <span aria-hidden="true">‹</span> Back
          </button>
        )}
        <h1 id={id} ref={heading} tabIndex={-1}>
          Settings
        </h1>
      </header>
      <fieldset>
        <legend>Theme</legend>
        {THEMES.map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name="theme"
              checked={theme === value}
              onChange={() =>
                updatePrefs((prefs) => ({ ...prefs, theme: value }))
              }
            />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Text size of songs</legend>
        <div className={styles.pair}>
          <button
            type="button"
            aria-label="A− smaller text"
            disabled={textSize <= TEXT_SIZES.min}
            onClick={() => sizeBy(-TEXT_SIZES.step)}
          >
            A−
          </button>
          <span className={styles.sample} style={{ fontSize: textSize }}>
            Am
          </span>
          <button
            type="button"
            aria-label="A+ bigger text"
            disabled={textSize >= TEXT_SIZES.max}
            onClick={() => sizeBy(TEXT_SIZES.step)}
          >
            A+
          </button>
        </div>
        <p className={styles.note} aria-live="polite">
          {textSize} px
        </p>
      </fieldset>
      <fieldset>
        <legend>Songs</legend>
        <p className={styles.note}>
          Changes not sent yet are sent first, and kept.
        </p>
        <button
          type="button"
          disabled={!onDownload || download === "running"}
          onClick={() => onDownload && void downloadAgain(onDownload)}
        >
          Download all songs again
        </button>
        <p role="status">{download && DOWNLOAD[download]}</p>
      </fieldset>
      <button
        type="button"
        className={styles.logOut}
        disabled={leaving}
        onClick={() => void logOut()}
      >
        {leaving ? "Logging out…" : "Log out"}
      </button>
    </section>
  );
}
