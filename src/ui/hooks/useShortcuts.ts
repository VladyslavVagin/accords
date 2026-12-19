import { type RefObject, useEffect, useEffectEvent } from "react";

// Keys by name, lower case: "e", "[", " ", "escape", "arrowdown"; Ctrl or Cmd with one as "mod+s".
export type Shortcuts = Record<string, (() => void) | undefined>;

const TYPING = "textarea, select, input:not([type=radio], [type=checkbox])";

// A key typed in a field is the field's, unless it comes with Ctrl or Cmd, or it is Esc in a field
// of the screen given, and Space presses the button that has the focus. A key another part of the
// page has taken (a menu's Esc) or one pressed in an open dialog is left to it.
export function useShortcuts(
  shortcuts: Shortcuts,
  screen?: RefObject<HTMLElement | null>,
) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as Element;
    const mod = event.ctrlKey || event.metaKey;
    if (event.defaultPrevented || event.altKey || target.closest("dialog")) {
      return;
    }
    const field = target.closest(TYPING);
    const ours = event.key === "Escape" && screen?.current?.contains(field);
    if (field && !mod && !ours) return;
    if (event.key === " " && target.closest("button, a")) return;
    const run = shortcuts[`${mod ? "mod+" : ""}${event.key.toLowerCase()}`];
    if (!run) return;
    event.preventDefault();
    run();
  });

  useEffect(() => {
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);
}
