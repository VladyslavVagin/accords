import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
const fingers = (...xs: number[]) => ({
  touches: xs.map((clientX) => ({ clientX, clientY: 0 })),
  cancelable: true,
});

// The test DOM has no layout: a page that scrolls 200 px and stops at its end.
function pageScrolls() {
  let top = 0;
  Object.defineProperties(document.scrollingElement!, {
    scrollHeight: { value: 1000, configurable: true },
    clientHeight: { value: 800, configurable: true },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, 200));
      },
      configurable: true,
    },
  });
  // Frames come only when the test moves the clock.
  vi.useFakeTimers({
    toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
  });
}

describe("Song", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.useRealTimers();
    for (const name of ["scrollHeight", "clientHeight", "scrollTop"]) {
      Reflect.deleteProperty(document.scrollingElement!, name);
    }
    Reflect.deleteProperty(navigator, "wakeLock");
  });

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

  it("auto-scrolls at the song's own speed, which can change while it runs", async () => {
    pageScrolls();
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    const play = button("Auto-scroll");
    expect(play.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("button", { name: "Faster" })).toBeNull();

    fireEvent.click(play);
    expect(play.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "Key up" })).toBeNull();
    expect(screen.getByText("1×")).toBeDefined();
    fireEvent.click(button("Faster"));
    expect(screen.getByText("1.25×").getAttribute("aria-live")).toBe("polite");
    expect(songPrefs(readPrefs(), PATH).scrollSpeed).toBe(1.25);
    for (let i = 0; i < 10; i++) fireEvent.click(button("Slower"));
    expect(screen.getByText("0.25×")).toBeDefined();

    fireEvent.click(play);
    expect(play.getAttribute("aria-pressed")).toBe("false");
    expect(button("Key up")).toBeDefined();
  });

  it("gives focus to ▶ when the song ends under the speed buttons", async () => {
    pageScrolls();
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    fireEvent.click(button("Auto-scroll"));
    button("Faster").focus();
    act(() => vi.advanceTimersByTime(60_000));
    expect(button("Auto-scroll").getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(button("Auto-scroll"));
  });

  it("pinches the sheet's text bigger and smaller, in the steps of A− and A+", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    // Outside the sheet a pinch is the page zoom, left to the browser.
    const title = screen.getByRole("heading", { name: "Ранок" });
    fireEvent.touchStart(title, fingers(100, 200));
    expect(fireEvent.touchMove(title, fingers(90, 215))).toBe(true);
    expect(readPrefs().textSize).toBe(18);
    const song = screen.getByText("Ранок тихо");
    fireEvent.touchStart(song, fingers(100, 200));
    fireEvent.touchMove(song, fingers(90, 215));
    expect(readPrefs().textSize).toBe(22);
    fireEvent.touchMove(song, fingers(0, 1000));
    expect(readPrefs().textSize).toBe(36);
    fireEvent.touchMove(song, fingers(100, 110));
    expect(readPrefs().textSize).toBe(12);
  });

  it("keeps the screen on while the song is open", async () => {
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ release }));
    Object.defineProperty(navigator, "wakeLock", {
      value: { request },
      configurable: true,
    });
    const { unmount } = render(
      <Song songs={repository(TEXT)} path={PATH} syncs={0} />,
    );
    expect(request).toHaveBeenCalledWith("screen");
    unmount();
    await vi.waitFor(() => expect(release).toHaveBeenCalled());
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
