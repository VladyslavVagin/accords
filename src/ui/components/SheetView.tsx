import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { layoutSong, type Span } from "@/domain/sheet-layout";
import styles from "./SheetView.module.css";

// Columns that fit: the sheet's width over the width of one letter of its font.
function useColumns() {
  const sheet = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [columns, setColumns] = useState(Infinity);

  const measure = useCallback(() => {
    const letter = probe.current!.getBoundingClientRect().width / 10;
    setColumns(
      letter ? Math.floor(sheet.current!.clientWidth / letter) : Infinity,
    );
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

  return { sheet, probe, columns };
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

type Props = { text: string; steps: number };

export function SheetView({ text, steps }: Props) {
  const { sheet, probe, columns } = useColumns();
  // A continued piece is indented by one column.
  const blocks = useMemo(
    () => layoutSong(text, { steps, maxCols: columns - 1 }),
    [text, steps, columns],
  );

  return (
    <div ref={sheet} className={styles.sheet}>
      <span ref={probe} className={styles.probe} aria-hidden="true">
        0000000000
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
