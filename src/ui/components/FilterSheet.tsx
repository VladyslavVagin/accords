import { useId, useLayoutEffect, useRef } from "react";
import styles from "./FilterSheet.module.css";

type Props = {
  title: string;
  options: { value: string; count: number }[];
  chosen: string[];
  onToggle: (value: string) => void;
  onClose: () => void;
};

// Each choice counts at once, so the list behind shows what it leaves.
export function FilterSheet({
  title,
  options,
  chosen,
  onToggle,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  // A tap beside the sheet lands on the dialog itself; the keyboard has Escape for it.
  useLayoutEffect(() => {
    const sheet = dialog.current!;
    const beside = (event: MouseEvent) =>
      event.target === sheet && sheet.close();
    sheet.showModal();
    sheet.addEventListener("click", beside);
    return () => sheet.removeEventListener("click", beside);
  }, []);
  const close = () => dialog.current?.close();

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby={heading}
      onClose={onClose}
    >
      <div className={styles.inside}>
        <h2 id={heading}>{title}</h2>
        {options.length === 0 && <p className={styles.none}>No songs left.</p>}
        <ul>
          {options.map(({ value, count }) => (
            <li key={value}>
              <label>
                <input
                  type="checkbox"
                  checked={chosen.includes(value)}
                  onChange={() => onToggle(value)}
                />
                {value} <span className={styles.count}>{count}</span>
              </label>
            </li>
          ))}
        </ul>
        <button className={styles.done} onClick={close}>
          Done
        </button>
      </div>
    </dialog>
  );
}
