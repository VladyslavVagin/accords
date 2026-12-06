import { useMemo, useSyncExternalStore } from "react";
import {
  type Prefs,
  parsePrefs,
  prefsText,
  readPrefs,
  writePrefs,
} from "@/client/prefs";

const listeners = new Set<() => void>();

// "storage" tells about changes made in another tab.
function subscribe(listener: () => void) {
  listeners.add(listener);
  addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", listener);
  };
}

// A full or refused storage only loses the change; the app goes on.
export function updatePrefs(change: (prefs: Prefs) => Prefs) {
  try {
    writePrefs(change(readPrefs()));
  } catch (error) {
    console.error(error);
  }
  listeners.forEach((listener) => listener());
}

// The stored text is the snapshot, so it compares equal until something changes.
export function usePrefs() {
  const text = useSyncExternalStore(subscribe, prefsText, () => null);
  return useMemo(() => parsePrefs(text), [text]);
}
