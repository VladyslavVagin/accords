import { type TextareaHTMLAttributes, useRef, useState } from "react";
import {
  deleteChord,
  moveChord,
  putChord,
  putSection,
  replaceChord,
} from "@/domain/chord-edit";
import { readMeta } from "@/domain/meta";
import { ChordPicker } from "./ChordPicker";
import { SheetView } from "./SheetView";
import styles from "./SongText.module.css";

type Props = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "onChange"
> & { value: string; onChange: (text: string) => void };

// The raw text, as on a PC, or chord mode: a tap on a letter puts a chord above it.
export function SongText({ value, onChange, ...textarea }: Props) {
  const [chords, setChords] = useState(false);
  return (
    <>
      <div className={styles.modes} role="group" aria-label="Write">
        <button
          type="button"
          aria-pressed={!chords}
          onClick={() => setChords(false)}
        >
          Text
        </button>
        <button
          type="button"
          aria-pressed={chords}
          onClick={() => setChords(true)}
        >
          Chords
        </button>
      </div>
      {chords ? (
        <ChordMode text={value} onChange={onChange} />
      ) : (
        <textarea
          {...textarea}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </>
  );
}

type Target = { line: number; column: number; letter?: string; chord?: string };

// The Key and Tags lines stay as they are: the lines and columns are the body's.
function ChordMode({
  text,
  onChange,
}: {
  text: string;
  onChange: (text: string) => void;
}) {
  const [target, setTarget] = useState<Target>();
  const chords = useRef<HTMLDivElement>(null);
  const { body } = readMeta(text);
  const change = (next: string) =>
    onChange(text.slice(0, text.length - body.length) + next);

  return (
    <div
      ref={chords}
      className={styles.chords}
      role="group"
      aria-label="Chords"
      tabIndex={-1}
    >
      <p className={styles.hint}>
        Tap a letter to put a chord above it, or a chord to change it.
      </p>
      <SheetView
        text={body}
        steps={0}
        edit={{
          letter: (line, column, letter) => setTarget({ line, column, letter }),
          chord: (line, column, chord) => setTarget({ line, column, chord }),
        }}
      />
      {target && (
        <ChordPicker
          text={body}
          title={
            target.chord
              ? `Change ${target.chord}`
              : `Chord above “${target.letter}”`
          }
          chord={target.chord}
          onChord={(chord) =>
            change(
              target.chord
                ? replaceChord(body, target.line, target.column, chord)
                : putChord(body, target.line, target.column, chord),
            )
          }
          onMove={
            target.chord
              ? (by) => {
                  const moved = moveChord(body, target.line, target.column, by);
                  if (moved === body) return;
                  change(moved);
                  setTarget({ ...target, column: target.column + by });
                }
              : undefined
          }
          onDelete={
            target.chord
              ? () => change(deleteChord(body, target.line, target.column))
              : undefined
          }
          onSection={
            target.chord
              ? undefined
              : (name) => change(putSection(body, target.line, name))
          }
          onClose={() => {
            setTarget(undefined);
            // The browser gives the focus back to what had it, if it is still there: a letter takes
            // none, and a chord deleted or moved takes its own with it. Not scrolled, as the chords
            // may be taller than the screen.
            if (!chords.current?.contains(document.activeElement))
              chords.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}
