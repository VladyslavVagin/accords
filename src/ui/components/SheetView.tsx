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

function marked(text: string, spans: Span[]) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [start, end] of spans) {
    parts.push(
      text.slice(at, start),
      <b key={start}>{text.slice(start, end)}</b>,
    );
    at = end;
  }
  return [...parts, text.slice(at)];
}

type Props = {
  text: string;
  steps: number;
  // Told the font size at which the widest line fits, rounded down to half a pixel.
  onFit?: (size: number) => void;
};

export function SheetView({ text, steps, onFit }: Props) {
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

  return (
    <div ref={sheet} className={styles.sheet}>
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
                  {marked(piece.chords, piece.spans)}
                </div>
                <div>{piece.lyrics}</div>
              </div>
            ))}
          </div>
        ) : (
          <div
            key={block.line}
            className={`${styles.line} ${styles[block.kind] ?? ""}`}
          >
            {block.kind === "chords"
              ? marked(block.text, block.spans)
              : block.text}
          </div>
        ),
      )}
    </div>
  );
}
