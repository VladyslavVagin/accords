import { type RefObject, useEffect, useEffectEvent } from "react";

// Keys by name, lower case: "e", "[", " ", "escape", "arrowdown"; Ctrl or Cmd with one as "mod+s".
export type Shortcuts = Record<string, (() => void) | undefined>;

const TYPING = "textarea, select, input:not([type=radio], [type=checkbox])";
const PLACES: Record<string, string> = {
  BracketLeft: "[",
  BracketRight: "]",
};

// A letter of another alphabet (у on the key of E in Ukrainian) is named by the key's place.
function nameOf({ key, code }: KeyboardEvent) {
  if (key.length > 1 || key <= "~") return key.toLowerCase();
  return PLACES[code] ?? code.replace(/^Key/, "").toLowerCase();
}

// A key typed in a field is the field's, unless it comes with Ctrl or Cmd, or it is Esc in a field
// of the screen given, and Space presses the button or box that has the focus. A key another part
// of the page has taken (a menu's Esc) is left to it, and every key to an open dialog.
export function useShortcuts(
  shortcuts: Shortcuts,
  screen?: RefObject<HTMLElement | null>,
) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as Element;
    const mod = event.ctrlKey || event.metaKey;
    if (event.defaultPrevented || event.altKey || event.isComposing) return;
    if (document.querySelector("dialog[open]")) return;
    const field = target.closest(TYPING);
    const ours = event.key === "Escape" && screen?.current?.contains(field);
    if (field && !mod && !ours) return;
    if (event.key === " " && target.closest("button, a, input")) return;
    const run = shortcuts[`${mod ? "mod+" : ""}${nameOf(event)}`];
    if (!run) return;
    event.preventDefault();
    run();
  });

  useEffect(() => {
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);
}
