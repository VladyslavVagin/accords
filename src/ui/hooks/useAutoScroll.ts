import { type RefObject, useEffect, useState } from "react";

// One pane scrolls the whole page; two panes scroll each pane on its own.
function scroller(element: HTMLElement) {
  for (
    let node: HTMLElement | null = element;
    node;
    node = node.parentElement
  ) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  }
  return document.scrollingElement as HTMLElement;
}

export function useAutoScroll(
  element: RefObject<HTMLElement | null>,
  pixelsPerSecond: number,
) {
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const box = scroller(element.current!);
    // Scrolls by whole pixels: Safari drops a fraction of one.
    let carry = 0;
    let last: number | undefined;
    let frame = requestAnimationFrame(function step(now) {
      carry += last === undefined ? 0 : ((now - last) / 1000) * pixelsPerSecond;
      last = now;
      const whole = Math.floor(carry);
      box.scrollTop += whole;
      carry -= whole;
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) {
        setRunning(false);
      } else {
        frame = requestAnimationFrame(step);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [running, pixelsPerSecond, element]);

  return { running, toggle: () => setRunning((on) => !on) };
}
