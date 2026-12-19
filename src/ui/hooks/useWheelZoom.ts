import { type RefObject, useEffect, useEffectEvent } from "react";

// About a notch of any mouse wheel; a trackpad pinch comes as Ctrl + wheel in many small moves.
const NOTCH = 40;

// Ctrl + wheel on the element: a step bigger or smaller, instead of the page zoom.
export function useWheelZoom(
  element: RefObject<HTMLElement | null>,
  step: (by: 1 | -1) => void,
) {
  const stepped = useEffectEvent((by: 1 | -1) => step(by));

  useEffect(() => {
    const box = element.current!;
    let wheeled = 0;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      wheeled += event.deltaY;
      if (Math.abs(wheeled) < NOTCH) return;
      stepped(wheeled < 0 ? 1 : -1);
      wheeled = 0;
    };
    box.addEventListener("wheel", wheel, { passive: false });
    return () => box.removeEventListener("wheel", wheel);
  }, [element]);
}
