import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSong } from "@/client/db";
import { readPrefs, songPrefs, writePrefs } from "@/client/prefs";
import type { Repository } from "@/client/repository";
import { Song } from "./Song";

const PATH = "Тестовий гурт - Ранок.txt";
const TEXT = "Tags: ukrainian, new\nCapo: 2\n\nAm      C\nРанок тихо\n";

const stored = (text: string): LocalSong => ({
  path: PATH,
  baseSha: null,
  text,
  state: "synced",
  rev: 1,
  updatedAt: 0,
});

function repository(text: string | null) {
  const get = vi.fn(async () => (text === null ? undefined : stored(text)));
  return { get } as unknown as Repository & { get: typeof get };
}

const chords = () =>
  [...document.querySelectorAll("b")].map((chord) => chord.textContent);
const button = (name: string | RegExp) => screen.getByRole("button", { name });

describe("Song", () => {
  beforeEach(() => localStorage.clear());

  it("shows the title, artist, info line and sheet", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    expect(screen.getByRole("heading", { name: "Ранок" })).toBeDefined();
    expect(screen.getByText("Тестовий гурт")).toBeDefined();
    expect(
      await screen.findByText("Key Am · Capo 2 · ukrainian, new"),
    ).toBeDefined();
    expect(chords()).toEqual(["Am", "C"]);
    // The info lines are in the info line, not the sheet.
    expect(screen.queryByText(/Tags:/)).toBeNull();
  });

  it("changes the key and remembers it for this song", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key up"));
    expect(chords()).toEqual(["Bm", "D"]);
    const info = screen.getByText("Key Bm (from Am) · Capo 2 · ukrainian, new");
    expect(info.getAttribute("aria-live")).toBe("polite");
    expect(songPrefs(readPrefs(), PATH).transpose).toBe(2);
    fireEvent.click(button("Key down"));
    fireEvent.click(button("Key down"));
    fireEvent.click(button("Key down"));
    expect(chords()).toEqual(["G#m", "B"]);
    expect(songPrefs(readPrefs(), PATH).transpose).toBe(11);
  });

  it("opens in the key it was left in", async () => {
    writePrefs({
      ...readPrefs(),
      songs: { [PATH]: { transpose: 2, scrollSpeed: 1, fitWidth: false } },
    });
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Bm/);
    expect(chords()).toEqual(["Bm", "D"]);
  });

  it("makes the text bigger and smaller, within limits", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    const size = () =>
      screen
        .getByRole("region", { name: "Ранок" })
        .style.getPropertyValue("--text-size");
    expect(size()).toBe("18px");
    fireEvent.click(button(/bigger text/));
    expect(size()).toBe("20px");
    expect(readPrefs().textSize).toBe(20);
    for (let i = 0; i < 20; i++) fireEvent.click(button(/smaller text/));
    expect(size()).toBe("12px");
  });

  it("stars and unstars the song", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    const star = button("Favorite");
    expect(star.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(star);
    expect(star.getAttribute("aria-pressed")).toBe("true");
    expect(readPrefs().favorites).toEqual([PATH]);
    fireEvent.click(star);
    expect(star.getAttribute("aria-pressed")).toBe("false");
    expect(readPrefs().favorites).toEqual([]);
  });

  it("reads the song again after each sync", async () => {
    const songs = repository(TEXT);
    const { rerender } = render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText("Ранок тихо");
    songs.get.mockResolvedValue(stored("G\nНовий рядок\n"));
    rerender(<Song songs={songs} path={PATH} syncs={1} />);
    await screen.findByText("Новий рядок");
  });

  it("says when the song is not on this device", async () => {
    render(<Song songs={repository(null)} path={PATH} syncs={0} />);
    await screen.findByText("This song is not on this device.");
    expect(screen.queryByRole("group", { name: "Song" })).toBeNull();
  });

  it("has Back only when asked to", () => {
    const back = vi.fn();
    const { rerender } = render(
      <Song songs={repository(TEXT)} path={PATH} syncs={0} onBack={back} />,
    );
    fireEvent.click(button("Back"));
    expect(back).toHaveBeenCalledOnce();
    rerender(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });
});
