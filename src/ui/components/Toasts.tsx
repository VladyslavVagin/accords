import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from "react";
import styles from "./Toasts.module.css";

export type ToastAction = { label: string; run: () => void };
type Toast = { id: number; text: string; action?: ToastAction };
type Show = (text: string, action?: ToastAction) => void;

const SHOWN_FOR = 4000;
const ToastContext = createContext<Show>(() => {});

export const useToast = () => useContext(ToastContext);

let lastId = 0;

// A toast with an action asks for something (Reload), so it stays until it is used.
export function Toasts({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const hide = useCallback(
    (id: number) => setToasts((all) => all.filter((toast) => toast.id !== id)),
    [],
  );
  const show = useCallback<Show>(
    (text, action) => {
      const id = ++lastId;
      setToasts((all) => [...all, { id, text, action }]);
      if (!action) setTimeout(() => hide(id), SHOWN_FOR);
    },
    [hide],
  );

  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className={styles.toasts}>
        {toasts.map(({ id, text, action }) => (
          <p key={id} className={styles.toast}>
            {text}
            {action && (
              <button
                type="button"
                onClick={() => {
                  hide(id);
                  action.run();
                }}
              >
                {action.label}
              </button>
            )}
          </p>
        ))}
      </div>
    </ToastContext>
  );
}
