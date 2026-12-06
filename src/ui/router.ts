import { useMemo, useSyncExternalStore } from "react";

export type Route = { screen: "library" } | { screen: "song"; path: string };

const LIBRARY: Route = { screen: "library" };

export function parseRoute(hash: string): Route {
  const match = /^#\/song\/(.+)$/.exec(hash);
  if (!match) return LIBRARY;
  try {
    return { screen: "song", path: decodeURIComponent(match[1]!) };
  } catch {
    return LIBRARY;
  }
}

export const routeHref = (route: Route) =>
  route.screen === "song" ? `#/song/${encodeURIComponent(route.path)}` : "#/";

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  addEventListener("popstate", listener);
  addEventListener("hashchange", listener);
  return () => {
    listeners.delete(listener);
    removeEventListener("popstate", listener);
    removeEventListener("hashchange", listener);
  };
}

// Entries the app made are marked, so Back returns to them instead of leaving the app.
// replace takes the open screen's place, for one that is gone.
export function go(route: Route, { replace = false } = {}) {
  if (location.hash === routeHref(route)) return;
  const entry = { accords: true };
  if (replace) history.replaceState(entry, "", routeHref(route));
  else history.pushState(entry, "", routeHref(route));
  changed();
}

export function back() {
  if (history.state?.accords) return history.back();
  history.replaceState(null, "", routeHref(LIBRARY));
  changed();
}

export function useRoute() {
  const hash = useSyncExternalStore(
    subscribe,
    () => location.hash,
    () => "",
  );
  return useMemo(() => parseRoute(hash), [hash]);
}
