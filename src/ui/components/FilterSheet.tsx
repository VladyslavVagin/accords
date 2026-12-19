import { BottomSheet } from "./BottomSheet";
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
  return (
    <BottomSheet title={title} onClose={onClose}>
      {options.length === 0 && <p className={styles.none}>No songs left.</p>}
      <ul className={styles.list}>
        {options.map(({ value, count }) => (
          <li key={value}>
            <label>
              <input
                type="checkbox"
                aria-label={`${value}, ${count} ${count === 1 ? "song" : "songs"}`}
                checked={chosen.includes(value)}
                onChange={() => onToggle(value)}
              />
              {value} <span className={styles.count}>{count}</span>
            </label>
          </li>
        ))}
      </ul>
      <button className={styles.done}>Done</button>
    </BottomSheet>
  );
}
