import type { MouseEvent, ReactNode } from "react";
import { go, type Route, routeHref } from "../router";

type Props = { to: Route; current?: boolean; children: ReactNode };

// A real link, so Ctrl/Cmd-click still opens a new tab; current: the page it opens shows already.
export function Link({ to, current, children }: Props) {
  function open(event: MouseEvent) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    event.preventDefault();
    go(to);
  }
  return (
    <a
      href={routeHref(to)}
      aria-current={current ? "page" : undefined}
      onClick={open}
    >
      {children}
    </a>
  );
}
