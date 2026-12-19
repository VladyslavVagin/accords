import { useEffect, useId, useRef, useState } from "react";
import type { LocalSong } from "@/client/db";
import type { Repository } from "@/client/repository";
import type { Kept } from "@/client/unsaved";
import { parseSongPath } from "@/domain/song-name";
import { fitsGitHub } from "@/shared/api";
import { SongText } from "../components/SongText";
import { useToast } from "../components/Toasts";
import { useKeepUnsaved } from "../hooks/useKeepUnsaved";
import { useLeaveGuard } from "../hooks/useLeaveGuard";
import { useScreen } from "../hooks/useScreen";
import { useShortcuts } from "../hooks/useShortcuts";
import styles from "./screen.module.css";

type Props = {
  songs: Repository;
  path: string;
  // What was typed when the app was closed in the background: the editor opens again with it.
  kept?: Kept<"edit"> | null;
  onClose: () => void;
  // After a change is stored on this device, so that it is uploaded.
  onChanged?: () => void;
};

// The raw text, as on a PC. A sync meanwhile does not change it: the save then ends in a conflict.
export function Editor({ songs, path, kept, onClose, onChanged }: Props) {
  // undefined while it loads, null when the song is not on this device.
  const [seen, setSeen] = useState<LocalSong | null | undefined>(kept?.seen);
  const [text, setText] = useState(kept?.text ?? "");
  const [saving, setSaving] = useState(false);
  const { title, artist } = parseSongPath(path);
  const heading = useScreen();
  const id = useId();
  const toast = useToast();
  const shown = useRef(false);
  const screen = useRef<HTMLElement>(null);
  const changed = !!seen && text !== seen.text;

  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  // Read once: the store opened again (after a while in the background) must not replace what was typed.
  useEffect(() => {
    if (seen !== undefined) return;
    let current = true;
    songs.get(path).then((found) => {
      if (!current) return;
      setSeen(found ?? null);
      setText(found?.text ?? "");
    }, console.error);
    return () => {
      current = false;
    };
  }, [songs, path, seen]);

  const letGo = useLeaveGuard(changed);
  useKeepUnsaved(changed ? { screen: "edit", seen, text } : null, !!kept);

  // Saving the text as opened would only put back a version a sync has replaced meanwhile.
  const save = async (song: LocalSong) => {
    if (!changed) return onClose();
    if (!fitsGitHub(text)) {
      return toast("This song is too long to save: over 256 KB.");
    }
    setSaving(true);
    try {
      if (await songs.save(path, text, song)) {
        letGo();
        onChanged?.();
        // Not from another screen the user went to meanwhile.
        if (shown.current) onClose();
        return;
      }
      toast(
        "Not saved: this song was changed in another tab. Copy your text and open the song again.",
      );
    } catch (error) {
      console.error(error);
      toast("This song could not be saved.");
    }
    setSaving(false);
  };
  const saveNow = () => {
    if (seen && !saving) void save(seen);
  };
  useShortcuts({ "mod+s": saveNow, escape: onClose }, screen);

  return (
    <section
      ref={screen}
      className={`${styles.screen} ${styles.song}`}
      aria-labelledby={id}
    >
      <header className={styles.header}>
        <div className={styles.actions}>
          <button type="button" className={styles.back} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.save}
            disabled={!seen || saving}
            onClick={saveNow}
          >
            Save
          </button>
        </div>
        <h1 id={id} ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {artist && <p className={styles.artist}>{artist}</p>}
      </header>
      {seen === null && (
        <p className={styles.note}>This song is not on this device.</p>
      )}
      {seen && (
        <SongText
          className={styles.text}
          aria-label="Song text"
          value={text}
          onChange={setText}
          wrap="off"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
        />
      )}
    </section>
  );
}
