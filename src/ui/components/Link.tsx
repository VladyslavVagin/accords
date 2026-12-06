import type { MouseEvent, ReactNode } from "react";
import { go, type Route, routeHref } from "../router";

// A real link, so Ctrl/Cmd-click still opens a new tab.
export function Link({ to, children }: { to: Route; children: ReactNode }) {
  function open(event: MouseEvent) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    event.preventDefault();
    go(to);
  }
  return (
    <a href={routeHref(to)} onClick={open}>
      {children}
    </a>
  );
}
