import { useEffect, useRef } from "react";

// A new screen takes the focus and names the page, so a screen reader announces it.
export function useScreen(title: string) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    document.title = title;
    return () => {
      document.title = "Accords";
    };
  }, [title]);

  return heading;
}
