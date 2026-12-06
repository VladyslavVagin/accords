import { useSyncExternalStore } from "react";

export type Layout = "one" | "two";

const TWO_PANES = "(min-width: 1024px)";

function subscribe(listener: () => void) {
  const query = matchMedia(TWO_PANES);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

// The server has no window, so it renders one pane; the client corrects it at once.
export const useLayout = () =>
  useSyncExternalStore<Layout>(
    subscribe,
    () => (matchMedia(TWO_PANES).matches ? "two" : "one"),
    () => "one",
  );
