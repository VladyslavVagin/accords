import { useMemo, useSyncExternalStore } from "react";

export type Route =
  | { screen: "library" | "new" | "settings" }
  | { screen: "song" | "edit"; path: string };

const LIBRARY: Route = { screen: "library" };

export function parseRoute(hash: string): Route {
  if (hash === "#/new" || hash === "#/settings") {
    return { screen: hash === "#/new" ? "new" : "settings" };
  }
  const match = /^#\/(song|edit)\/(.+)$/.exec(hash);
  if (!match) return LIBRARY;
  try {
    const screen = match[1] as "song" | "edit";
    return { screen, path: decodeURIComponent(match[2]!) };
  } catch {
    return LIBRARY;
  }
}

export const routeHref = (route: Route) =>
  "path" in route
    ? `#/${route.screen}/${encodeURIComponent(route.path)}`
    : route.screen === "library"
      ? "#/"
      : `#/${route.screen}`;

// The screen open, with changes not saved, asks before it is left. Once it may be left, it asks no more.
let guard: { href: string; ask: () => boolean } | undefined;

export function guardLeaving(ask: () => boolean) {
  const own = { href: location.hash, ask };
  guard = own;
  return () => {
    if (guard === own) guard = undefined;
  };
}

export function mayLeave() {
  if (guard && !guard.ask()) return false;
  guard = undefined;
  return true;
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

// The browser's Back has already left: a screen that may not be left is put back.
function moved() {
  if (guard && location.hash !== guard.href && !mayLeave()) {
    history.pushState({ accords: true }, "", guard.href);
  }
  changed();
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    addEventListener("popstate", moved);
    addEventListener("hashchange", moved);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    removeEventListener("popstate", moved);
    removeEventListener("hashchange", moved);
  };
}

// Entries the app made are marked, so Back returns to them instead of leaving the app.
// replace takes the open screen's place, for one that is gone.
export function go(route: Route, { replace = false } = {}) {
  if (location.hash === routeHref(route) || !mayLeave()) return;
  // A place taken keeps the app's mark only: Back from a screen opened by its address stays in the
  // app, and Next follows an address change whose state is not its own.
  const entry = replace && !history.state?.accords ? null : { accords: true };
  if (replace) history.replaceState(entry, "", routeHref(route));
  else history.pushState(entry, "", routeHref(route));
  changed();
}

// A screen opened by its address goes to the one given instead.
export function back(to: Route = LIBRARY) {
  if (!mayLeave()) return;
  if (history.state?.accords) return history.back();
  history.replaceState(null, "", routeHref(to));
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
