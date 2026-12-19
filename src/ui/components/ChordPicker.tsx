import { useId, useState } from "react";
import {
  CHORD_TYPES,
  chordFrom,
  rootsOf,
  sectionNames,
  songChords,
} from "@/domain/chord-picker";
import { BottomSheet } from "./BottomSheet";
import styles from "./ChordPicker.module.css";

type Props = {
  // The text the chord goes in: its notation, its chords and its language.
  text: string;
  title: string;
  // The chord tapped, to change; none for a letter tapped.
  chord?: string;
  onChord: (chord: string) => void;
  onMove?: (by: number) => void;
  onDelete?: () => void;
  onSection?: (name: string) => void;
  onClose: () => void;
};

type ChoicesProps = {
  label: string;
  options: string[];
  // Each one on or off; none for a choice taken at once, which closes the sheet.
  chosen?: string | null;
  // The name of an empty option.
  none?: string;
  onChoose: (option: string) => void;
};

function Choices({ label, options, chosen, none, onChoose }: ChoicesProps) {
  const id = useId();
  return (
    <div className={styles.choices} role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      {options.map((option) => (
        <button
          key={option}
          type={chosen === undefined ? "submit" : "button"}
          aria-pressed={chosen === undefined ? undefined : option === chosen}
          onClick={() => onChoose(option)}
        >
          {option || none}
        </button>
      ))}
    </div>
  );
}

export function ChordPicker({
  text,
  title,
  chord,
  onChord,
  onMove,
  onDelete,
  onSection,
  onClose,
}: Props) {
  const start = chordFrom(chord ?? "");
  const [root, setRoot] = useState(start.root);
  const [type, setType] = useState(start.type);
  const [bass, setBass] = useState(start.bass ?? "");
  const [opened] = useState(text);
  const roots = rootsOf(text);
  const inSong = songChords(text);
  const chosen = root && `${root}${type}${bass && `/${bass}`}`;
  const verb = chord ? "Change to" : "Put";

  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className={styles.picker}>
        {inSong.length > 0 && (
          <Choices label="In this song" options={inSong} onChoose={onChord} />
        )}
        <Choices
          label="Root"
          options={roots}
          chosen={root}
          onChoose={setRoot}
        />
        <Choices
          label="Type"
          options={CHORD_TYPES}
          chosen={type}
          none="major"
          onChoose={setType}
        />
        <Choices
          label="Bass"
          options={["", ...roots]}
          chosen={bass}
          none="none"
          onChoose={setBass}
        />
        {onSection && (
          <Choices
            label="Section above"
            options={sectionNames(text)}
            onChoose={onSection}
          />
        )}
      </div>
      <div className={styles.actions}>
        {onMove && (
          <>
            <button
              type="button"
              aria-label="Move left"
              onClick={() => onMove(-1)}
            >
              ←
            </button>
            <button
              type="button"
              aria-label="Move right"
              onClick={() => onMove(1)}
            >
              →
            </button>
          </>
        )}
        {onDelete && <button onClick={onDelete}>Delete</button>}
        {/* A move is made at once: there is nothing to cancel then. */}
        <button>{text === opened ? "Cancel" : "Done"}</button>
        <button
          className={styles.put}
          disabled={!chosen}
          onClick={() => chosen && onChord(chosen)}
        >
          {chosen ? `${verb} ${chosen}` : verb}
        </button>
      </div>
    </BottomSheet>
  );
}
