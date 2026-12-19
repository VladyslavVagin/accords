import { useEffect, useEffectEvent } from "react";
import { keepUnsaved, type Unsaved } from "@/client/unsaved";

// An iPhone may close the app while it is in the background, so what is typed and not saved is
// kept on this device while the app is hidden; it is forgotten once the app shows again or the
// screen is left. A screen opened again with it forgets it at once.
export function useKeepUnsaved(unsaved: Unsaved | null, opened: boolean) {
  const keep = useEffectEvent((hidden: boolean) =>
    keepUnsaved(hidden ? unsaved : null),
  );

  useEffect(() => {
    if (opened) keepUnsaved(null);
    const changed = () => keep(document.visibilityState === "hidden");
    const closed = () => keep(true);
    document.addEventListener("visibilitychange", changed);
    addEventListener("pagehide", closed);
    return () => {
      document.removeEventListener("visibilitychange", changed);
      removeEventListener("pagehide", closed);
      keepUnsaved(null);
    };
  }, [opened]);
}
