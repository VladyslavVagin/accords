import { useEffect, useRef } from "react";

// A new screen takes the focus on its title, so a screen reader announces it.
export function useScreen() {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), []);

  return heading;
}
