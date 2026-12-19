import { useSyncExternalStore } from "react";
import {
  type Prefs,
  parsePrefs,
  prefsText,
  readPrefs,
  setSongPrefs,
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

// A key chosen for the song at this path, and not saved into it, is forgotten.
export const letKeyGo = (path: string) =>
  updatePrefs((prefs) => setSongPrefs(prefs, path, { key: null }));

let last: { text: string | null; prefs: Prefs } | undefined;

// One parse for each stored text, whoever reads it. A value the change left alone keeps its
// identity, so a memo on it holds.
function prefsFrom(text: string | null) {
  if (last?.text === text) return last.prefs;
  const prefs = Object.fromEntries(
    Object.entries(parsePrefs(text)).map(([key, value]) => {
      const old = last?.prefs[key as keyof Prefs];
      return [key, JSON.stringify(old) === JSON.stringify(value) ? old : value];
    }),
  ) as Prefs;
  last = { text, prefs };
  return prefs;
}

// The stored text is the snapshot, so it compares equal until something changes.
export function usePrefs() {
  const text = useSyncExternalStore(subscribe, prefsText, () => null);
  return prefsFrom(text);
}
