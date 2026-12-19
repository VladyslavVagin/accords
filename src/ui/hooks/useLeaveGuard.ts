import { useLayoutEffect, useRef } from "react";
import { guardLeaving } from "../router";

// While a screen has changes not saved, leaving it asks first; on a desktop, closing or reloading
// the page too. What it returns lets go, for a screen that leaves once it has saved.
export function useLeaveGuard(changed: boolean) {
  const letGo = useRef(() => {});

  useLayoutEffect(() => {
    if (!changed) return;
    const unload = (event: Event) => event.preventDefault();
    addEventListener("beforeunload", unload);
    letGo.current = guardLeaving(() =>
      confirm("Leave without saving your changes?"),
    );
    return () => {
      letGo.current();
      removeEventListener("beforeunload", unload);
    };
  }, [changed]);

  return () => letGo.current();
}
