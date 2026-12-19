import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { layoutSong, longestLine, type Span } from "@/domain/sheet-layout";
import styles from "./SheetView.module.css";

// The ruler's font size is its own, so the size that fits never depends on the size shown.
const RULER = 100;
// A browser rounds a letter width to 1/64 px: up to 0.4 % wider at the smallest text size, 8 px.
const ROUNDING = 0.996;

// Columns that fit: the sheet's width over the width of one letter of its font.
// Room: the columns that would fit at a font size of 1 px.
function useColumns() {
  const sheet = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [columns, setColumns] = useState(Infinity);
  const [room, setRoom] = useState(Infinity);

  const measure = useCallback(() => {
    const width = sheet.current!.clientWidth;
    const letter = probe.current!.getBoundingClientRect().width / 10;
    const rulerLetter = ruler.current!.getBoundingClientRect().width / 10;
    setColumns(letter ? Math.floor(width / letter) : Infinity);
    setRoom(rulerLetter ? (width * RULER) / rulerLetter : Infinity);
  }, []);
  // After each render and before its paint, so the first paint and a new text size are never
  // wrapped for the wrong width: an observer reports a frame late.
  useLayoutEffect(measure);
  // A change without a render here: the pane's width, or a text size set while the sheet was memoized.
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(sheet.current!);
    observer.observe(probe.current!);
    return () => observer.disconnect();
  }, [measure]);

  return { sheet, probe, ruler, columns, room };
}

// Where a letter or a chord tapped is in the text: its line, and its column there.
type Edit = {
  letter: (line: number, column: number, letter: string) => void;
  chord: (line: number, column: number, chord: string) => void;
};

// offset: the column of the piece in its line.
function marked(
  text: string,
  spans: Span[],
  tap?: (column: number, chord: string) => void,
  offset = 0,
) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [start, end] of spans) {
    const chord = text.slice(start, end);
    parts.push(
      text.slice(at, start),
      tap ? (
        <button
          key={start}
          type="button"
          onClick={() => tap(offset + start, chord)}
        >
          {chord}
        </button>
      ) : (
        <b key={start}>{chord}</b>
      ),
    );
    at = end;
  }
  return [...parts, text.slice(at)];
}

// Each letter its own, so a tap tells its column. A letter may be more code units (an emoji, an
// accent), and columns count code units, as the text does. The Segmenter is made only here, as
// Firefox has it from 125 only: an older one still shows songs.
function letters(text: string, offset: number, edit?: Edit) {
  if (!edit) return text;
  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return Array.from(graphemes.segment(text), ({ segment, index }) => (
    <span key={index} data-column={offset + index}>
      {segment}
    </span>
  ));
}

type Props = {
  text: string;
  steps: number;
  // Told the font size at which the widest line fits, rounded down to half a pixel.
  onFit?: (size: number) => void;
  // Lay out with no steps, so the columns are the text's.
  edit?: Edit;
};

export function SheetView({ text, steps, onFit, edit }: Props) {
  const { sheet, probe, ruler, columns, room } = useColumns();
  // A continued piece is indented by one column.
  const blocks = useMemo(
    () => layoutSong(text, { steps, maxCols: columns - 1 }),
    [text, steps, columns],
  );
  const widest = useMemo(
    () => longestLine(layoutSong(text, { steps })),
    [text, steps],
  );
  const fit = Math.floor((2 * room * ROUNDING) / (widest + 1)) / 2;
  useLayoutEffect(() => onFit?.(fit), [onFit, fit]);
  // One listener for all the letters.
  const tapLetter = (event: React.MouseEvent) => {
    const letter = (event.target as HTMLElement).closest("[data-column]");
    const line = letter?.parentElement?.dataset.line;
    if (letter && line) {
      const column = Number(letter.getAttribute("data-column"));
      edit?.letter(Number(line), column, letter.textContent ?? "");
    }
  };

  return (
    <div
      ref={sheet}
      className={`${styles.sheet} ${edit ? styles.edit : ""}`}
      role="presentation"
      onClick={edit && tapLetter}
    >
      <span className={styles.probes} aria-hidden="true">
        <span ref={probe}>0000000000</span>
        <span ref={ruler} style={{ fontSize: RULER }}>
          0000000000
        </span>
      </span>
      {blocks.map((block) =>
        block.type === "pair" ? (
          <div key={block.line}>
            {block.pieces.map((piece, i) => (
              <div key={i} className={piece.cont ? styles.cont : undefined}>
                <div className={styles.chords}>
                  {marked(
                    piece.chords,
                    piece.spans,
                    edit && ((...at) => edit.chord(block.line, ...at)),
                    piece.offset,
                  )}
                </div>
                <div data-line={edit && block.line + 1}>
                  {letters(piece.lyrics, piece.offset, edit)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            key={block.line}
            className={`${styles.line} ${styles[block.kind] ?? ""}`}
            data-line={edit && block.line}
          >
            {block.kind === "chords"
              ? marked(
                  block.text,
                  block.spans,
                  edit && ((...at) => edit.chord(block.line, ...at)),
                )
              : block.kind === "text"
                ? letters(block.text, 0, edit)
                : block.text}
          </div>
        ),
      )}
    </div>
  );
}
