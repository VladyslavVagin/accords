import { type RefObject, useEffect, useEffectEvent, useState } from "react";

// After the user moves the song, it waits for the scroll to rest this long.
const REST = 500;
// A hidden page gets no frames, and the time it was away does not count.
const LONGEST_FRAME = 100;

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
  onEnd: () => void,
) {
  const [running, setRunning] = useState(false);
  const ended = useEffectEvent(onEnd);

  useEffect(() => {
    if (!running) return;
    const box = scroller(element.current!);
    let at = box.scrollTop;
    let moved = -Infinity;
    let last: number | undefined;
    let carry = 0;
    let frame = requestAnimationFrame(function step(now) {
      if (box.scrollTop !== at) {
        at = box.scrollTop;
        moved = now;
        carry = 0;
      }
      if (last !== undefined && now - moved >= REST) {
        carry += (Math.min(now - last, LONGEST_FRAME) / 1000) * pixelsPerSecond;
      }
      last = now;
      // By whole pixels, since Safari drops a fraction of one; at the end the box moves no further.
      if (carry >= 1) {
        box.scrollTop = at + Math.floor(carry);
        carry %= 1;
        if (box.scrollTop <= at) {
          ended();
          setRunning(false);
          return;
        }
        at = box.scrollTop;
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, pixelsPerSecond, element]);

  const toggle = () => {
    const box = scroller(element.current!);
    if (!running) {
      if (box.scrollHeight <= box.clientHeight) return;
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) {
        box.scrollTop = 0;
      }
    }
    setRunning(!running);
  };

  return { running, toggle };
}
