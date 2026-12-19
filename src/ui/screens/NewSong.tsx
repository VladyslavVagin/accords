import {
  type InputHTMLAttributes,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import type { Repository } from "@/client/repository";
import type { Kept } from "@/client/unsaved";
import { type Draft, type Problem, songFromForm } from "@/domain/new-song";
import { fitsGitHub } from "@/shared/api";
import { SongText } from "../components/SongText";
import { useToast } from "../components/Toasts";
import { useKeepUnsaved } from "../hooks/useKeepUnsaved";
import { useLeaveGuard } from "../hooks/useLeaveGuard";
import { letKeyGo } from "../hooks/usePrefs";
import { useScreen } from "../hooks/useScreen";
import { useShortcuts } from "../hooks/useShortcuts";
import styles from "./screen.module.css";

type Field = keyof Draft;

type Props = {
  songs: Repository;
  // Empty for a new song; filled in for a copy or an import.
  draft: Draft;
  // The form when the app was closed in the background: it opens again as it was.
  kept?: Kept<"new"> | null;
  onClose: () => void;
  // After the song is stored on this device, so that it is uploaded.
  onChanged?: () => void;
  onSaved: (path: string) => void;
};

const FIELDS: [Field, string, InputHTMLAttributes<HTMLInputElement>][] = [
  ["artist", "Artist", { autoCapitalize: "words" }],
  ["title", "Title", {}],
  ["key", "Key", { autoCorrect: "off", placeholder: "Am" }],
  ["tags", "Tags", { autoCapitalize: "none", autoCorrect: "off" }],
];

export function NewSong({
  songs,
  draft,
  kept,
  onClose,
  onChanged,
  onSaved,
}: Props) {
  const [start] = useState(kept?.draft ?? draft);
  const [form, setForm] = useState(kept?.form ?? draft);
  const [problem, setProblem] = useState<Problem>();
  const [saving, setSaving] = useState(false);
  const heading = useScreen();
  const id = useId();
  const toast = useToast();
  const inputs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  const shown = useRef(false);
  const screen = useRef<HTMLElement>(null);
  const changed = (Object.keys(form) as Field[]).some(
    (field) => form[field] !== start[field],
  );
  const letGo = useLeaveGuard(changed);
  useKeepUnsaved(
    changed ? { screen: "new", draft: start, form } : null,
    !!kept,
  );

  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const change = (field: Field, value: string) => {
    setForm({ ...form, [field]: value });
    setProblem(undefined);
  };
  // Shown before the field takes the focus, so a screen reader reads it with the field.
  const point = (field: Field, problem: string) => {
    flushSync(() => setProblem({ field, problem }));
    inputs.current[field]?.focus();
  };

  const save = async () => {
    const song = songFromForm(form);
    if ("problem" in song) return point(song.field, song.problem);
    if (!fitsGitHub(song.text)) {
      return toast("This song is too long to save: over 256 KB.");
    }
    setSaving(true);
    try {
      if (await songs.create(song.path, song.text)) {
        // One waiting for a song gone that had this name would move this one.
        letKeyGo(song.path);
        letGo();
        onChanged?.();
        // Not from another screen the user went to meanwhile.
        if (shown.current) onSaved(song.path);
        return;
      }
      point("title", "There is already a song with this name.");
    } catch (error) {
      console.error(error);
      toast("This song could not be saved.");
    }
    setSaving(false);
  };
  useShortcuts(
    {
      "mod+s": () => {
        if (!saving) void save();
      },
      escape: onClose,
    },
    screen,
  );

  return (
    <section
      ref={screen}
      className={`${styles.screen} ${styles.song}`}
      aria-labelledby={`${id}-title`}
    >
      <header className={styles.header}>
        <div className={styles.actions}>
          <button type="button" className={styles.back} onClick={onClose}>
            Cancel
          </button>
          <button form={`${id}-form`} className={styles.save} disabled={saving}>
            Save
          </button>
        </div>
        <h1 id={`${id}-title`} ref={heading} tabIndex={-1}>
          New song
        </h1>
      </header>
      <form
        id={`${id}-form`}
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className={styles.fields}>
          {FIELDS.map(([field, label, attributes]) => (
            <div key={field}>
              <label>
                {label}
                <input
                  ref={(input) => {
                    inputs.current[field] = input;
                  }}
                  value={form[field]}
                  onChange={(event) => change(field, event.target.value)}
                  aria-invalid={problem?.field === field || undefined}
                  aria-describedby={
                    problem?.field === field ? `${id}-problem` : undefined
                  }
                  spellCheck={false}
                  {...attributes}
                />
              </label>
              {problem?.field === field && (
                <p id={`${id}-problem`} className={styles.problem} role="alert">
                  {problem.problem}
                </p>
              )}
            </div>
          ))}
        </div>
        <SongText
          className={styles.text}
          aria-label="Song text"
          placeholder="The lyrics, each chord on the line above its word"
          value={form.text}
          onChange={(text) => change("text", text)}
          wrap="off"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
        />
      </form>
    </section>
  );
}
