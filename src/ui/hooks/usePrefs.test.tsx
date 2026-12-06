import { act, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { readPrefs, writePrefs } from "@/client/prefs";
import { updatePrefs, usePrefs } from "./usePrefs";

function Sort() {
  return <p>{usePrefs().sort}</p>;
}

describe("usePrefs", () => {
  beforeEach(() => localStorage.clear());

  it("shows the stored preferences and each change", () => {
    writePrefs({ ...readPrefs(), sort: "artist" });
    render(<Sort />);
    expect(screen.getByText("artist")).toBeDefined();
    act(() => updatePrefs((prefs) => ({ ...prefs, sort: "recent" })));
    expect(screen.getByText("recent")).toBeDefined();
    expect(readPrefs().sort).toBe("recent");
  });

  it("keeps each value a change left alone, so a memo on it holds", () => {
    writePrefs({ ...readPrefs(), favorites: ["Song.txt"] });
    const { result } = renderHook(() => usePrefs());
    const before = result.current;
    act(() => updatePrefs((prefs) => ({ ...prefs, textSize: 20 })));
    expect(result.current.textSize).toBe(20);
    expect(result.current.favorites).toBe(before.favorites);
    expect(result.current.filters).toBe(before.filters);
    act(() => updatePrefs((prefs) => ({ ...prefs, favorites: [] })));
    expect(result.current.favorites).toEqual([]);
  });

  it("follows a change made in another tab", () => {
    render(<Sort />);
    writePrefs({ ...readPrefs(), sort: "artist" });
    act(() => window.dispatchEvent(new StorageEvent("storage")));
    expect(screen.getByText("artist")).toBeDefined();
  });
});
