import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import styles from "./BottomSheet.module.css";

type Props = {
  title: string;
  onClose: () => void;
  // A button inside closes the sheet after its own click, unless it is type="button".
  children: ReactNode;
};

export function BottomSheet({ title, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  // A tap beside the sheet lands on the dialog itself; the keyboard has Escape for it. A text
  // selected from inside may end there too, so the press must start there.
  useLayoutEffect(() => {
    const sheet = dialog.current!;
    let pressed = false;
    const press = (event: PointerEvent) => {
      pressed = event.target === sheet;
    };
    const beside = (event: MouseEvent) =>
      pressed && event.target === sheet && sheet.close();
    sheet.showModal();
    sheet.addEventListener("pointerdown", press);
    sheet.addEventListener("click", beside);
    return () => {
      sheet.removeEventListener("pointerdown", press);
      sheet.removeEventListener("click", beside);
    };
  }, []);

  // Out of a form it is opened from: forms cannot nest, and its submit must not reach that one.
  return createPortal(
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby={heading}
      onClose={onClose}
    >
      <form
        method="dialog"
        className={styles.inside}
        onSubmit={(event) => event.stopPropagation()}
      >
        <h2 id={heading}>{title}</h2>
        {children}
      </form>
    </dialog>,
    document.body,
  );
}
