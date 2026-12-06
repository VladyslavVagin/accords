import { type RefObject, useEffect, useEffectEvent } from "react";

const spread = (touches: TouchList) =>
  Math.hypot(
    touches[0]!.clientX - touches[1]!.clientX,
    touches[0]!.clientY - touches[1]!.clientY,
  );

// A two-finger pinch on the element scales the size it had when the pinch began.
export function usePinchZoom(
  element: RefObject<HTMLElement | null>,
  size: number,
  setSize: (size: number) => void,
) {
  const current = useEffectEvent(() => size);
  const scaled = useEffectEvent((next: number) => setSize(next));

  useEffect(() => {
    const box = element.current!;
    let start: { spread: number; size: number } | undefined;
    const begin = (event: TouchEvent) => {
      const apart = event.touches.length === 2 ? spread(event.touches) : 0;
      start = apart ? { spread: apart, size: current() } : undefined;
    };
    const move = (event: TouchEvent) => {
      if (!start || event.touches.length !== 2) return;
      // Not passive, so the page itself does not zoom.
      event.preventDefault();
      scaled((start.size * spread(event.touches)) / start.spread);
    };
    box.addEventListener("touchstart", begin);
    box.addEventListener("touchmove", move, { passive: false });
    return () => {
      box.removeEventListener("touchstart", begin);
      box.removeEventListener("touchmove", move);
    };
  }, [element]);
}
