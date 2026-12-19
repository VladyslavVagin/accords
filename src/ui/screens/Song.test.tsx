import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSong } from "@/client/db";
import { readPrefs, setSongPrefs, songPrefs, writePrefs } from "@/client/prefs";
import type { Repository } from "@/client/repository";
import { draftOf } from "@/domain/new-song";
import { Toasts } from "../components/Toasts";
import { routeHref } from "../router";
import { Song } from "./Song";

const PATH = "Тестовий гурт - Ранок.txt";
const TEXT = "Tags: ukrainian, new\nCapo: 2\n\nAm      C\nРанок тихо\n";
const IN_BM = TEXT.replace("Am      C", "Bm      D");

const stored = (text: string): LocalSong => ({
  path: PATH,
  baseSha: null,
  text,
  state: "synced",
  rev: 1,
  updatedAt: 0,
});

// A save is stored as asked, unless the test says otherwise.
function repository(text: string | null) {
  const get = vi.fn(async () => (text === null ? undefined : stored(text)));
  const save = vi.fn(
    async (
      _path: string,
      next: string,
      seen: LocalSong,
    ): Promise<LocalSong | undefined> => ({
      ...seen,
      text: next,
      rev: seen.rev + 1,
    }),
  );
  const remove = vi.fn(async (): Promise<boolean> => true);
  const keepMine = vi.fn(async (): Promise<LocalSong | undefined> => undefined);
  const useGitHub = vi.fn(
    async (): Promise<LocalSong | undefined> => undefined,
  );
  return { get, save, remove, keepMine, useGitHub } as unknown as Repository & {
    get: typeof get;
    save: typeof save;
    remove: typeof remove;
    keepMine: typeof keepMine;
    useGitHub: typeof useGitHub;
  };
}

// The phone's version of TEXT, and GitHub's newer one (null: deleted there).
const conflict = (remote: LocalSong["remote"]): LocalSong => ({
  ...stored(TEXT),
  baseSha: "s1",
  state: "conflict",
  remote,
});
const GITHUB = { sha: "s2", text: "G\nНова версія\n" };

// Each menu item closes the menu, so each choice opens it again.
function choose(name: string) {
  fireEvent.click(button("More"));
  fireEvent.click(button(name));
}

// The clock moves only when the test says, so a save waiting for the last press can be watched.
const clockStops = () =>
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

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
    vi.restoreAllMocks();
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

  it("changes the key at once, and saves it into the song a moment after the last press", async () => {
    const songs = repository(TEXT);
    const onChanged = vi.fn();
    render(<Song songs={songs} path={PATH} syncs={0} onChanged={onChanged} />);
    await screen.findByText(/Key Am/);
    clockStops();
    fireEvent.click(button("Key up"));
    await pass(900);
    fireEvent.click(button("Key up"));
    expect(chords()).toEqual(["Bm", "D"]);
    const info = screen.getByText("Key Bm (from Am) · Capo 2 · ukrainian, new");
    // Out of the button: a browser may leave a button's insides out of what it reads.
    const live = info.closest("[aria-live]")!;
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.closest("button")).toBeNull();
    expect(songPrefs(readPrefs(), PATH).key).toBe("Bm");
    await pass(999);
    expect(songs.save).not.toHaveBeenCalled();

    await pass(1);
    expect(songs.save).toHaveBeenCalledOnce();
    expect(songs.save).toHaveBeenCalledWith(PATH, IN_BM, stored(TEXT));
    expect(screen.getByText("Key Bm · Capo 2 · ukrainian, new")).toBeDefined();
    expect(chords()).toEqual(["Bm", "D"]);
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
    expect(onChanged).toHaveBeenCalledOnce();

    fireEvent.click(button("Key down"));
    fireEvent.click(button("Key down"));
    fireEvent.click(button("Key down"));
    expect(chords()).toEqual(["G#m", "B"]);
    await pass(1000);
    expect(songs.save).toHaveBeenLastCalledWith(
      PATH,
      TEXT.replace("Am      C", "G#m     B"),
      { ...stored(TEXT), text: IN_BM, rev: 2 },
    );
  });

  it("saves nothing when the key comes back to the song's own", async () => {
    const songs = repository(TEXT);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    clockStops();
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key down"));
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
    await pass(1000);
    expect(songs.save).not.toHaveBeenCalled();
  });

  it("keeps a key pressed while the last one is being saved", async () => {
    const songs = repository(TEXT);
    let finish = () => {};
    songs.save.mockImplementationOnce(
      (_path, text, seen) =>
        new Promise((resolve) => {
          finish = () => resolve({ ...seen, text, rev: 2 });
        }),
    );
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    clockStops();
    fireEvent.click(button("Key up"));
    await pass(1000);
    fireEvent.click(button("Key up"));
    await pass(1000);
    expect(songs.save).toHaveBeenCalledOnce();
    await act(async () => finish());
    expect(chords()).toEqual(["Bm", "D"]);
    expect(songPrefs(readPrefs(), PATH).key).toBe("Bm");
    await pass(1000);
    expect(songs.save).toHaveBeenLastCalledWith(PATH, IN_BM, {
      ...stored(TEXT),
      text: TEXT.replace("Am      C", "A#m     C#"),
      rev: 2,
    });
  });

  it("saves the song's own key back when it is pressed while a save is on its way", async () => {
    const songs = repository(TEXT);
    let finish = () => {};
    songs.save.mockImplementationOnce(
      (_path, text, seen) =>
        new Promise((resolve) => {
          finish = () => resolve({ ...seen, text, rev: 2 });
        }),
    );
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    clockStops();
    fireEvent.click(button("Key up"));
    await pass(1000);
    fireEvent.click(button("Key down"));
    await pass(0);
    expect(songPrefs(readPrefs(), PATH).key).toBe("Am");
    await act(async () => finish());
    await pass(1000);
    expect(songs.save).toHaveBeenLastCalledWith(PATH, TEXT, {
      ...stored(TEXT),
      text: TEXT.replace("Am      C", "A#m     C#"),
      rev: 2,
    });
    await pass(0);
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
  });

  it("lets the song's own key go when the save on its way fails", async () => {
    const songs = repository(TEXT);
    let fail = () => {};
    songs.save.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          fail = () => reject(new Error("closed"));
        }),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Toasts>
        <Song songs={songs} path={PATH} syncs={0} />
      </Toasts>,
    );
    await screen.findByText(/Key Am/);
    clockStops();
    fireEvent.click(button("Key up"));
    await pass(1000);
    fireEvent.click(button("Key down"));
    await act(async () => fail());
    await pass(1000);
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
    expect(songs.save).toHaveBeenCalledOnce();
  });

  it("saves the new key at once when the song is left before then", async () => {
    const songs = repository(TEXT);
    const { unmount } = render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    fireEvent.click(button("Key up"));
    unmount();
    expect(songs.save).toHaveBeenCalledWith(
      PATH,
      TEXT.replace("Am      C", "A#m     C#"),
      stored(TEXT),
    );
    await waitFor(() => expect(songPrefs(readPrefs(), PATH).key).toBeNull());
  });

  it("saves into the song a key chosen here before", async () => {
    writePrefs(setSongPrefs(readPrefs(), PATH, { key: "Bm" }));
    const songs = repository(TEXT);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Bm/);
    expect(chords()).toEqual(["Bm", "D"]);
    await waitFor(
      () => expect(songs.save).toHaveBeenCalledWith(PATH, IN_BM, stored(TEXT)),
      { timeout: 2000 },
    );
  });

  it("lets a key go that the song is in already, or cannot be moved to", async () => {
    for (const key of ["Am", "C"]) {
      writePrefs(setSongPrefs(readPrefs(), PATH, { key }));
      const { unmount } = render(
        <Song songs={repository(TEXT)} path={PATH} syncs={0} />,
      );
      await screen.findByText("Key Am · Capo 2 · ukrainian, new");
      await waitFor(() => expect(songPrefs(readPrefs(), PATH).key).toBeNull());
      unmount();
    }
  });

  it("keeps a new key waiting while the song is in a conflict", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(GITHUB));
    const { unmount } = render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByRole("alert");
    clockStops();
    fireEvent.click(button("Key up"));
    await pass(1000);
    unmount();
    expect(songs.save).not.toHaveBeenCalled();
    expect(songPrefs(readPrefs(), PATH).key).toBe("Bbm");

    songs.get.mockResolvedValue(stored(TEXT));
    render(<Song songs={songs} path={PATH} syncs={0} />);
    // The song loads, and only then the wait for the save starts.
    await pass(0);
    expect(screen.getByText(/Key A#m \(from Am\)/)).toBeDefined();
    await pass(999);
    expect(songs.save).not.toHaveBeenCalled();
    await pass(1);
    expect(songs.save).toHaveBeenCalledWith(
      PATH,
      TEXT.replace("Am      C", "A#m     C#"),
      stored(TEXT),
    );
  });

  it("saves the key a second after Keep mine settles a conflict", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(GITHUB));
    const mine: LocalSong = { ...stored(TEXT), state: "modified", rev: 2 };
    songs.keepMine.mockResolvedValue(mine);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByRole("alert");
    clockStops();
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Keep mine"));
    await pass(0);
    await pass(999);
    expect(songs.save).not.toHaveBeenCalled();
    await pass(1);
    expect(songs.save).toHaveBeenCalledWith(PATH, IN_BM, mine);
  });

  it("moves GitHub's version, when chosen, to the key, not past it", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(GITHUB));
    songs.useGitHub.mockResolvedValue(stored("Key: Bm\n\nBm\nНова версія\n"));
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByRole("alert");
    clockStops();
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Use GitHub version"));
    await pass(0);
    await pass(1000);
    expect(chords()).toEqual(["Bm"]);
    expect(songs.save).not.toHaveBeenCalled();
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
  });

  it("moves the version it finds after a refused save to the key", async () => {
    const songs = repository(TEXT);
    songs.save.mockResolvedValueOnce(undefined);
    const newer = TEXT.replace("Ранок тихо", "Ранок інший");
    render(
      <Toasts>
        <Song songs={songs} path={PATH} syncs={0} />
      </Toasts>,
    );
    await screen.findByText(/Key Am/);
    clockStops();
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key up"));
    songs.get.mockResolvedValue(stored(newer));
    await pass(1000);
    expect(screen.getByText(/This song changed meanwhile/)).toBeDefined();
    await pass(1000);
    expect(songs.save).toHaveBeenLastCalledWith(
      PATH,
      newer.replace("Am      C", "Bm      D"),
      stored(newer),
    );
  });

  it("does not bring a song back that is deleted before its key is saved", async () => {
    vi.stubGlobal("confirm", () => true);
    const songs = repository(TEXT);
    const onClose = vi.fn();
    const { unmount } = render(
      <Song songs={songs} path={PATH} syncs={0} onClose={onClose} />,
    );
    let finish = () => {};
    songs.remove.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(true))),
    );
    await screen.findByText(/Key Am/);
    clockStops();
    fireEvent.click(button("Key up"));
    choose("Delete");
    await pass(1000);
    await act(async () => finish());
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(songs.save).not.toHaveBeenCalled();
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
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
    expect(size()).toBe("8px");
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
    expect(readPrefs().textSize).toBe(8);
  });

  it("takes the keys of a keyboard: [ ] for the key, - = for the size, Space, E and Esc", async () => {
    pageScrolls();
    history.replaceState(null, "", "/");
    const onClose = vi.fn();
    render(
      <Song songs={repository(TEXT)} path={PATH} syncs={0} onClose={onClose} />,
    );
    await screen.findByText(/Key Am/);
    const press = (key: string) => fireEvent.keyDown(document.body, { key });
    press("]");
    press("]");
    press("[");
    expect(songPrefs(readPrefs(), PATH).key).toBe("Bbm");
    press("=");
    press("+");
    press("-");
    expect(readPrefs().textSize).toBe(20);
    press(" ");
    expect(button("Auto-scroll").getAttribute("aria-pressed")).toBe("true");
    press(" ");
    expect(button("Auto-scroll").getAttribute("aria-pressed")).toBe("false");
    press("Escape");
    expect(onClose).toHaveBeenCalledOnce();
    press("e");
    expect(location.hash).toBe(routeHref({ screen: "edit", path: PATH }));
  });

  it("closes with Esc its menu, frets or tags first, then itself", async () => {
    const onClose = vi.fn();
    render(
      <Song songs={repository(TEXT)} path={PATH} syncs={0} onClose={onClose} />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "More" }));
    fireEvent.keyDown(button("Fit to width"), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Fit to width" })).toBeNull();
    fireEvent.click(button(/Capo 2/));
    fireEvent.keyDown(button("5"), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    fireEvent.click(button(/Capo 2/));
    fireEvent.keyDown(button(/Capo 2/), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    choose("Edit tags");
    fireEvent.keyDown(button("Cancel"), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Tags" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("makes the sheet's text bigger and smaller with Ctrl + wheel, a step a notch", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    const song = screen.getByText("Ранок тихо");
    // The test DOM leaves ctrlKey out of a wheel event.
    const wheel = (deltaY: number, ctrlKey = true) => {
      const event = new WheelEvent("wheel", {
        deltaY,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, "ctrlKey", { value: ctrlKey });
      let passed = true;
      act(() => {
        passed = song.dispatchEvent(event);
      });
      return passed;
    };
    expect(wheel(-100, false)).toBe(true);
    expect(readPrefs().textSize).toBe(18);
    expect(wheel(-100)).toBe(false);
    expect(readPrefs().textSize).toBe(20);
    // A trackpad pinch comes as many small moves.
    wheel(20);
    expect(readPrefs().textSize).toBe(20);
    wheel(20);
    expect(readPrefs().textSize).toBe(18);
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

  it("opens the editor", async () => {
    history.replaceState(null, "", "/");
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(location.hash).toBe(routeHref({ screen: "edit", path: PATH }));
  });

  it("makes a copy under a new title", async () => {
    const onNew = vi.fn();
    render(
      <Song songs={repository(TEXT)} path={PATH} syncs={0} onNew={onNew} />,
    );
    await screen.findByText(/Key Am/);
    choose("Duplicate");
    expect(onNew).toHaveBeenCalledExactlyOnceWith({
      ...draftOf(PATH, TEXT),
      title: "Ранок (2)",
    });
    // In the key shown, saved or not yet.
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key up"));
    choose("Duplicate");
    expect(onNew).toHaveBeenLastCalledWith({
      ...draftOf(PATH, IN_BM),
      title: "Ранок (2)",
    });
  });

  it("says when the song is not on this device, and lets its key go", async () => {
    writePrefs(setSongPrefs(readPrefs(), PATH, { key: "Bm" }));
    render(<Song songs={repository(null)} path={PATH} syncs={0} />);
    await screen.findByText("This song is not on this device.");
    expect(screen.queryByRole("group", { name: "Song" })).toBeNull();
    await waitFor(() => expect(songPrefs(readPrefs(), PATH).key).toBeNull());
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

  it("opens its menu, and closes it with Esc or a tap outside", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    const more = button("More");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    fireEvent.pointerDown(button("Fit to width"));
    fireEvent.keyDown(button("Fit to width"), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Fit to width" })).toBeNull();
    expect(document.activeElement).toBe(more);

    fireEvent.click(more);
    fireEvent.pointerDown(screen.getByText("Ранок тихо"));
    expect(more.getAttribute("aria-expanded")).toBe("false");
  });

  it("fits the text to the width until the size is set by hand", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    const song = screen.getByRole("region", { name: "Ранок" });
    const size = () => song.style.getPropertyValue("--text-size");
    // The test DOM has no layout, so any line fits at the biggest size.
    choose("Fit to width");
    expect(songPrefs(readPrefs(), PATH).fitWidth).toBe(true);
    expect(size()).toBe("36px");
    fireEvent.click(button("More"));
    expect(button("Fit to width").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button("More"));

    fireEvent.click(button("A− smaller text"));
    expect(songPrefs(readPrefs(), PATH).fitWidth).toBe(false);
    expect(size()).toBe("34px");

    choose("Fit to width");
    const sheet = screen.getByText("Ранок тихо");
    fireEvent.touchStart(sheet, fingers(100, 200));
    fireEvent.touchMove(sheet, fingers(100, 175));
    expect(songPrefs(readPrefs(), PATH).fitWidth).toBe(false);
    expect(size()).toBe("28px");
  });

  it("sets the capo with a tap on the info line and one on its fret", async () => {
    const songs = repository(TEXT);
    const onChanged = vi.fn();
    render(<Song songs={songs} path={PATH} syncs={0} onChanged={onChanged} />);
    await screen.findByText("Key Am · Capo 2 · ukrainian, new");
    const line = button("Key Am · Capo 2 · ukrainian, new");
    expect(line.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(line);
    expect(line.getAttribute("aria-expanded")).toBe("true");
    const frets = screen.getByRole("group", { name: "Capo" });
    expect(
      [...frets.querySelectorAll("button")].map((fret) => fret.textContent),
    ).toEqual(["No capo", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(document.activeElement).toBe(button("2"));
    expect(button("2").getAttribute("aria-pressed")).toBe("true");
    expect(button("4").getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(button("4"));
    expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    await screen.findByText("Key Am · Capo 4 · ukrainian, new");
    expect(songs.save).toHaveBeenCalledWith(
      PATH,
      TEXT.replace("Capo: 2", "Capo: 4"),
      stored(TEXT),
    );
    expect(onChanged).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(
      button("Key Am · Capo 4 · ukrainian, new"),
    );
  });

  it("takes the capo away, and says there is none", async () => {
    const songs = repository(TEXT);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    fireEvent.click(await screen.findByText(/Capo 2/));
    fireEvent.click(button("No capo"));
    await screen.findByText("Key Am · No capo · ukrainian, new");
    expect(songs.save).toHaveBeenCalledWith(
      PATH,
      TEXT.replace("Capo: 2\n", ""),
      stored(TEXT),
    );
    fireEvent.click(button(/No capo/));
    expect(document.activeElement).toBe(button("No capo"));
  });

  it.each(["0", "12"])(
    "opens the frets on one pressed for Capo: %s, or the first, so Esc closes them",
    async (fret) => {
      render(
        <Song
          songs={repository(TEXT.replace("Capo: 2", `Capo: ${fret}`))}
          path={PATH}
          syncs={0}
        />,
      );
      fireEvent.click(await screen.findByText(/capo/i));
      expect(document.activeElement).toBe(button("No capo"));
      expect(button("No capo").getAttribute("aria-pressed")).toBe(
        String(fret === "0"),
      );
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    },
  );

  it("saves a capo chosen while the key waits, and then the key", async () => {
    const songs = repository(TEXT);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Capo 2/);
    clockStops();
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key up"));
    fireEvent.click(button(/Capo 2/));
    fireEvent.click(button("4"));
    await pass(0);
    await pass(1000);
    expect(songs.save).toHaveBeenLastCalledWith(
      PATH,
      "Tags: ukrainian, new\nCapo: 4\n\nBm      D\nРанок тихо\n",
      expect.anything(),
    );
  });

  it("closes the frets with Esc, a second tap or the same fret, changing nothing", async () => {
    const songs = repository(TEXT);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Capo 2/);
    const line = button(/Capo 2/);
    fireEvent.click(line);
    fireEvent.keyDown(button("5"), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    expect(document.activeElement).toBe(line);
    fireEvent.click(line);
    fireEvent.click(line);
    expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    fireEvent.click(line);
    fireEvent.click(button("2"));
    expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    expect(document.activeElement).toBe(line);
    // The tags take the info line's place, the frets with it.
    fireEvent.click(line);
    choose("Edit tags");
    fireEvent.click(button("Cancel"));
    expect(screen.queryByRole("group", { name: "Capo" })).toBeNull();
    expect(songs.save).not.toHaveBeenCalled();
  });

  it("edits the tags, or leaves them with Cancel or Esc", async () => {
    const songs = repository(TEXT);
    const onChanged = vi.fn();
    render(<Song songs={songs} path={PATH} syncs={0} onChanged={onChanged} />);
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    let tags = screen.getByRole("textbox", { name: "Tags" });
    expect(tags).toHaveProperty("value", "ukrainian, new");
    expect(document.activeElement).toBe(tags);
    fireEvent.keyDown(tags, { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Tags" })).toBeNull();
    expect(document.activeElement).toBe(button("More"));
    choose("Edit tags");
    fireEvent.click(button("Cancel"));
    expect(screen.queryByRole("textbox", { name: "Tags" })).toBeNull();
    expect(songs.save).not.toHaveBeenCalled();

    choose("Edit tags");
    tags = screen.getByRole("textbox", { name: "Tags" });
    fireEvent.change(tags, { target: { value: "ukrainian, christmas" } });
    fireEvent.click(button("Save"));
    await screen.findByText("Key Am · Capo 2 · ukrainian, christmas");
    expect(songs.save).toHaveBeenCalledWith(
      PATH,
      TEXT.replace("ukrainian, new", "ukrainian, christmas"),
      stored(TEXT),
    );
    expect(screen.queryByRole("textbox", { name: "Tags" })).toBeNull();
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("saves nothing over a change it has not shown, and shows the song as it is now", async () => {
    const songs = repository(TEXT);
    const onChanged = vi.fn();
    songs.save.mockResolvedValue(undefined);
    render(
      <Toasts>
        <Song songs={songs} path={PATH} syncs={0} onChanged={onChanged} />
      </Toasts>,
    );
    await screen.findByText(/Key Am/);
    songs.get.mockResolvedValue(stored("Tags: old\n\nG\nНовий рядок\n"));
    choose("Edit tags");
    fireEvent.click(button("Save"));
    await screen.findByText(/This song changed meanwhile/);
    await screen.findByText("Новий рядок");
    expect(onChanged).not.toHaveBeenCalled();
    // The field stays, now with the tags it saves over.
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveProperty(
      "value",
      "old",
    );
  });

  it("keeps the tags field over what this screen saved meanwhile", async () => {
    const songs = repository(TEXT);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    clockStops();
    fireEvent.click(button("Key up"));
    fireEvent.click(button("Key up"));
    await pass(1000);
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
    const keyed = TEXT.replace("Am      C", "Bm      D");
    fireEvent.change(screen.getByRole("textbox", { name: "Tags" }), {
      target: { value: "christmas" },
    });
    fireEvent.click(button("Save"));
    await vi.waitFor(() =>
      expect(songs.save).toHaveBeenLastCalledWith(
        PATH,
        keyed.replace("ukrainian, new", "christmas"),
        { ...stored(TEXT), text: keyed, rev: 2 },
      ),
    );
  });

  it("closes the tags field when the song leaves this device", async () => {
    const songs = repository(TEXT);
    const { rerender } = render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    songs.get.mockResolvedValue(undefined);
    rerender(<Song songs={songs} path={PATH} syncs={1} />);
    await screen.findByText("This song is not on this device.");
    expect(screen.queryByRole("textbox", { name: "Tags" })).toBeNull();
  });

  it("shows the tags a sync pulled meanwhile, and keeps what was typed while they stay", async () => {
    const songs = repository(TEXT);
    const { rerender } = render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    const field = () => screen.getByRole("textbox", { name: "Tags" });
    fireEvent.change(field(), { target: { value: "christmas" } });
    songs.get.mockResolvedValue(stored(TEXT.replace("тихо", "новий")));
    rerender(<Song songs={songs} path={PATH} syncs={1} />);
    await screen.findByText("Ранок новий");
    expect(field()).toHaveProperty("value", "christmas");

    // The focus stays where it is, even on the page.
    field().blur();
    songs.get.mockResolvedValue(stored("Tags: old\n\nG\nНовий рядок\n"));
    rerender(<Song songs={songs} path={PATH} syncs={2} />);
    await screen.findByText("Новий рядок");
    expect(field()).toHaveProperty("value", "old");
    expect(document.activeElement).toBe(document.body);
    field().focus();
    const pulled = stored("Tags: old, new\n\nG\nНовий рядок\n");
    songs.get.mockResolvedValue(pulled);
    rerender(<Song songs={songs} path={PATH} syncs={3} />);
    await vi.waitFor(() => expect(field()).toHaveProperty("value", "old, new"));
    expect(document.activeElement).toBe(field());
    fireEvent.change(field(), { target: { value: "old, christmas" } });
    fireEvent.click(button("Save"));
    await vi.waitFor(() =>
      expect(songs.save).toHaveBeenCalledWith(
        PATH,
        "Tags: old, christmas\n\nG\nНовий рядок\n",
        pulled,
      ),
    );
  });

  it("shows tags pulled meanwhile in the field as soon as the song shows them", async () => {
    // A Save in between would go over tags the field has not shown.
    const songs = repository(TEXT);
    const { rerender } = render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    songs.get.mockResolvedValue(stored("Tags: old\n\nG\nНовий рядок\n"));
    rerender(<Song songs={songs} path={PATH} syncs={1} />);
    const shown = await waitFor(() => {
      screen.getByText("Новий рядок");
      return screen.getByRole<HTMLInputElement>("textbox", { name: "Tags" })
        .value;
    });
    expect(shown).toBe("old");
  });

  it("puts the focus in the tags field when Edit tags is chosen while it is open", async () => {
    render(<Song songs={repository(TEXT)} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    choose("Edit tags");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Tags" }),
    );
  });

  it("stores the tags once when Save is pressed twice", async () => {
    const songs = repository(TEXT);
    render(<Song songs={songs} path={PATH} syncs={0} />);
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    fireEvent.click(button("Save"));
    fireEvent.click(button("Save"));
    await vi.waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Tags" })).toBeNull(),
    );
    expect(songs.save).toHaveBeenCalledOnce();
  });

  it("says so when the song cannot be stored", async () => {
    const songs = repository(TEXT);
    songs.save.mockRejectedValue(new Error("QuotaExceededError"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Toasts>
        <Song songs={songs} path={PATH} syncs={0} />
      </Toasts>,
    );
    await screen.findByText(/Key Am/);
    choose("Edit tags");
    fireEvent.click(button("Save"));
    await screen.findByText("This song could not be saved.");
    expect(screen.getByRole("textbox", { name: "Tags" })).toBeDefined();
  });
});

describe("a song in conflict, or deleted", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps the phone's version over GitHub's newer one", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(GITHUB));
    songs.keepMine.mockResolvedValue({
      ...stored(TEXT),
      baseSha: "s2",
      state: "modified",
      rev: 2,
    });
    const onChanged = vi.fn();
    render(<Song songs={songs} path={PATH} syncs={0} onChanged={onChanged} />);
    // Only what happened is the alert, not the buttons after it.
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "This song was changed on GitHub too.",
    );
    // A delete in a conflict would drop only the phone's version.
    fireEvent.click(button("More"));
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    fireEvent.click(button("Keep mine"));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(songs.keepMine).toHaveBeenCalledWith(PATH);
    expect(onChanged).toHaveBeenCalledOnce();
    expect(screen.getByText("Ранок тихо")).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Ранок" }),
    );
  });

  it("takes GitHub's version instead", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(GITHUB));
    songs.useGitHub.mockResolvedValue({
      ...stored(GITHUB.text),
      baseSha: "s2",
      rev: 2,
    });
    const onChanged = vi.fn();
    render(<Song songs={songs} path={PATH} syncs={0} onChanged={onChanged} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Use GitHub version" }),
    );
    await screen.findByText("Нова версія");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("shows the song as it is when another tab chose meanwhile", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValueOnce(conflict(GITHUB));
    render(<Song songs={songs} path={PATH} syncs={0} />);
    fireEvent.click(await screen.findByRole("button", { name: "Keep mine" }));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByText("Ранок тихо")).toBeDefined();
  });

  it("puts back a song deleted on GitHub", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(null));
    songs.keepMine.mockResolvedValue({ ...stored(TEXT), state: "new", rev: 2 });
    render(<Song songs={songs} path={PATH} syncs={0} />);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "This song was deleted on GitHub.",
    );
    fireEvent.click(button("Keep mine"));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(songs.keepMine).toHaveBeenCalledWith(PATH);
  });

  it("deletes a song deleted on GitHub here too once asked, and closes", async () => {
    writePrefs(setSongPrefs(readPrefs(), PATH, { key: "Bm" }));
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(null));
    const ask = vi.fn(() => false);
    vi.stubGlobal("confirm", ask);
    const onClose = vi.fn();
    render(<Song songs={songs} path={PATH} syncs={0} onClose={onClose} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete here too" }),
    );
    // The phone's version is the only copy left.
    expect(ask).toHaveBeenCalledWith(
      "Delete “Ранок” here too? This is the last copy.",
    );
    expect(songs.useGitHub).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    songs.get.mockResolvedValue(undefined);
    fireEvent.click(button("Delete here too"));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(songs.useGitHub).toHaveBeenCalledWith(PATH);
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
  });

  it("deletes the song once asked, and closes", async () => {
    const songs = repository(TEXT);
    const onChanged = vi.fn();
    const onClose = vi.fn();
    const ask = vi.fn(() => false);
    vi.stubGlobal("confirm", ask);
    render(
      <Song
        songs={songs}
        path={PATH}
        syncs={0}
        onChanged={onChanged}
        onClose={onClose}
      />,
    );
    await screen.findByText(/Key Am/);
    choose("Delete");
    expect(ask).toHaveBeenCalledWith(
      "Delete “Ранок”? It is deleted on GitHub too.",
    );
    expect(songs.remove).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    choose("Delete");
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(songs.remove).toHaveBeenCalledWith(PATH, stored(TEXT));
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("deletes nothing that changed since it showed, and shows the song as it is now", async () => {
    const songs = repository(TEXT);
    songs.remove.mockResolvedValue(false);
    vi.stubGlobal("confirm", () => true);
    const onClose = vi.fn();
    render(
      <Toasts>
        <Song songs={songs} path={PATH} syncs={0} onClose={onClose} />
      </Toasts>,
    );
    await screen.findByText(/Key Am/);
    songs.get.mockResolvedValue(conflict(GITHUB));
    choose("Delete");
    await screen.findByText(
      "This song changed meanwhile. Nothing was deleted.",
    );
    await screen.findByRole("alert");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("says so when the song cannot be deleted or chosen", async () => {
    const songs = repository(TEXT);
    songs.get.mockResolvedValue(conflict(GITHUB));
    songs.useGitHub.mockRejectedValue(new Error("QuotaExceededError"));
    songs.remove.mockRejectedValue(new Error("QuotaExceededError"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("confirm", () => true);
    const onClose = vi.fn();
    const { rerender } = render(
      <Toasts>
        <Song songs={songs} path={PATH} syncs={0} onClose={onClose} />
      </Toasts>,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Use GitHub version" }),
    );
    await screen.findByText("This song could not be changed.");
    songs.get.mockResolvedValue(stored(TEXT));
    rerender(
      <Toasts>
        <Song songs={songs} path={PATH} syncs={1} onClose={onClose} />
      </Toasts>,
    );
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    choose("Delete");
    await screen.findByText("This song could not be deleted.");
    expect(onClose).not.toHaveBeenCalled();
  });
});
