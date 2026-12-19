import { type RefObject, useEffect, useId, useRef, useState } from "react";
import styles from "./Menu.module.css";

export type MenuItem = {
  label: string;
  run: () => void;
  disabled?: boolean;
  // An item that is on or off; ✓ while it is on.
  on?: boolean;
};

type Props = {
  ref: RefObject<HTMLButtonElement | null>;
  label: string;
  symbol?: string;
  className?: string;
  items: MenuItem[];
};

// Closes on Esc, on a tap outside or with a choice, and gives the focus back to its button.
export function Menu({ ref, label, symbol = "⋮", className, items }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      ref.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    // Before the page's own keys, so Esc closes only the menu.
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open, ref]);

  return (
    <div ref={box} className={styles.box}>
      <button
        ref={ref}
        type="button"
        className={className}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {symbol}
      </button>
      {open && (
        <div id={id} className={styles.menu}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              aria-pressed={item.on}
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                ref.current?.focus();
                item.run();
              }}
            >
              <span aria-hidden="true">{item.on && "✓"}</span>
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
