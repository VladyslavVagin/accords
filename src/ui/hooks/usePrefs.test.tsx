import { act, render, screen } from "@testing-library/react";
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

  it("follows a change made in another tab", () => {
    render(<Sort />);
    writePrefs({ ...readPrefs(), sort: "artist" });
    act(() => window.dispatchEvent(new StorageEvent("storage")));
    expect(screen.getByText("artist")).toBeDefined();
  });
});
