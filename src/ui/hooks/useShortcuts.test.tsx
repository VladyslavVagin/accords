import { fireEvent, render, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useShortcuts } from "./useShortcuts";

describe("useShortcuts", () => {
  it("runs the key's action, and Ctrl or Cmd with a key as mod", () => {
    const edit = vi.fn();
    const save = vi.fn();
    renderHook(() => useShortcuts({ e: edit, "mod+s": save }));
    fireEvent.keyDown(document.body, { key: "e" });
    fireEvent.keyDown(document.body, { key: "E", shiftKey: true });
    expect(edit).toHaveBeenCalledTimes(2);
    expect(fireEvent.keyDown(document.body, { key: "s", ctrlKey: true })).toBe(
      false,
    );
    fireEvent.keyDown(document.body, { key: "s", metaKey: true });
    expect(save).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(document.body, { key: "e", altKey: true });
    fireEvent.keyDown(document.body, { key: "e", ctrlKey: true });
    expect(edit).toHaveBeenCalledTimes(2);
  });

  it("leaves the keys typed in a field to it, but not Ctrl or Cmd ones", () => {
    const edit = vi.fn();
    const save = vi.fn();
    renderHook(() => useShortcuts({ e: edit, " ": edit, "mod+s": save }));
    const { container } = render(
      <>
        <input aria-label="Title" />
        <textarea aria-label="Song text" />
        <input type="radio" aria-label="Dark" />
      </>,
    );
    const [title, text, radio] = container.querySelectorAll("input, textarea");
    fireEvent.keyDown(title!, { key: "e" });
    fireEvent.keyDown(text!, { key: " " });
    expect(edit).not.toHaveBeenCalled();
    fireEvent.keyDown(text!, { key: "s", ctrlKey: true });
    expect(save).toHaveBeenCalledOnce();
    fireEvent.keyDown(radio!, { key: "e" });
    expect(edit).toHaveBeenCalledOnce();
  });

  it("takes Esc in a field of its own screen, not of another", () => {
    const close = vi.fn();
    const { container } = render(
      <>
        <section>
          <textarea aria-label="Song text" />
        </section>
        <input type="search" aria-label="Search" />
      </>,
    );
    const screen = { current: container.querySelector("section") };
    renderHook(() => useShortcuts({ escape: close }, screen));
    fireEvent.keyDown(container.querySelector("input")!, { key: "Escape" });
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(container.querySelector("textarea")!, { key: "Escape" });
    expect(close).toHaveBeenCalledOnce();
  });

  it("leaves Space to a button or link that has the focus", () => {
    const play = vi.fn();
    renderHook(() => useShortcuts({ " ": play }));
    const { container } = render(
      <>
        <button>Key up</button>
        <a href="#/">Settings</a>
      </>,
    );
    fireEvent.keyDown(container.querySelector("button")!, { key: " " });
    fireEvent.keyDown(container.querySelector("a")!, { key: " " });
    expect(play).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: " " });
    expect(play).toHaveBeenCalledOnce();
  });

  it("leaves a key another part of the page has taken, and an open dialog its own", () => {
    const close = vi.fn();
    renderHook(() => useShortcuts({ escape: close }));
    const taken = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    taken.preventDefault();
    document.body.dispatchEvent(taken);
    const { container } = render(
      <dialog open>
        <button>Done</button>
      </dialog>,
    );
    fireEvent.keyDown(container.querySelector("button")!, { key: "Escape" });
    expect(close).not.toHaveBeenCalled();
  });
});
