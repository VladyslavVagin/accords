import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSong } from "@/client/db";
import type { Repository } from "@/client/repository";
import { type Kept, keepUnsaved, readUnsaved } from "@/client/unsaved";
import { Toasts } from "../components/Toasts";
import { back, go, routeHref } from "../router";
import { Editor } from "./Editor";

const PATH = "Тестовий гурт - Ранок.txt";
const TEXT = "Key: Am\n\nAm      C\nРанок тихо\n";
const SONG = { screen: "song", path: PATH } as const;
const EDIT = { screen: "edit", path: PATH } as const;

const stored = (text: string): LocalSong => ({
  path: PATH,
  baseSha: "s1",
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
  return { get, save } as unknown as Repository & {
    get: typeof get;
    save: typeof save;
  };
}

// Opened from the song, as the app does: Cancel and Save go back to it.
function open(
  songs = repository(TEXT),
  onClose = () => back(SONG),
  kept: Kept<"edit"> | null = null,
) {
  go(SONG);
  go(EDIT);
  const onChanged = vi.fn();
  const editor = (songs: Repository) => (
    <Toasts>
      <Editor
        songs={songs}
        path={PATH}
        kept={kept}
        onClose={onClose}
        onChanged={onChanged}
      />
    </Toasts>
  );
  const { rerender, unmount } = render(editor(songs));
  // The app opens the store again when the browser has closed it, e.g. after a while in the background.
  const reopen = (again: Repository) => rerender(editor(again));
  return { songs, onChanged, reopen, unmount };
}

const field = () => screen.findByRole("textbox", { name: "Song text" });
const button = (name: string) => screen.getByRole("button", { name });
async function type(text: string) {
  fireEvent.change(await field(), { target: { value: text } });
}
function show(state: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  history.replaceState(null, "", "/");
  vi.stubGlobal(
    "confirm",
    vi.fn(() => false),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the editor", () => {
  it("shows the text as written, a line of the song on each line", async () => {
    open();
    const text = await field();
    expect(text).toHaveProperty("value", TEXT);
    expect(text.getAttribute("wrap")).toBe("off");
    expect(text.getAttribute("spellcheck")).toBe("false");
    expect(text.getAttribute("autocapitalize")).toBe("none");
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Ранок" }),
    );
  });

  it("saves over the song as it was opened, then goes back to it", async () => {
    const { songs, onChanged } = open();
    await type("G\nНовий ранок\n");
    fireEvent.click(button("Save"));
    await waitFor(() => expect(location.hash).toBe(routeHref(SONG)));
    expect(songs.save).toHaveBeenCalledExactlyOnceWith(
      PATH,
      "G\nНовий ранок\n",
      stored(TEXT),
    );
    expect(onChanged).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("saves with Ctrl+S or Cmd+S, typed in the text, once while saving", async () => {
    const { songs } = open();
    await type("G\nНовий ранок\n");
    fireEvent.keyDown(await field(), { key: "s", metaKey: true });
    fireEvent.keyDown(await field(), { key: "s", ctrlKey: true });
    await waitFor(() => expect(location.hash).toBe(routeHref(SONG)));
    expect(songs.save).toHaveBeenCalledOnce();
  });

  it("closes with Esc, typed in the text, asking first when it changed", async () => {
    open();
    await type("G\n");
    fireEvent.keyDown(await field(), { key: "Escape" });
    expect(confirm).toHaveBeenCalledOnce();
    expect(location.hash).toBe(routeHref(EDIT));
    vi.mocked(confirm).mockReturnValue(true);
    fireEvent.keyDown(await field(), { key: "Escape" });
    await waitFor(() => expect(location.hash).toBe(routeHref(SONG)));
  });

  it("goes back without saving when nothing changed", async () => {
    const { songs } = open();
    await field();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(location.hash).toBe(routeHref(SONG)));
    expect(songs.save).not.toHaveBeenCalled();
  });

  it("keeps the text typed when the songs are opened again", async () => {
    const { reopen } = open();
    await type("G\nМій ранок\n");
    const again = repository(TEXT);
    reopen(again);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await field()).toHaveProperty("value", "G\nМій ранок\n");
    expect(again.get).not.toHaveBeenCalled();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(again.save).toHaveBeenCalledOnce());
  });

  it("reads the song from the songs opened again when the first read never ended", async () => {
    const songs = repository(TEXT);
    songs.get.mockReturnValue(new Promise(() => {}));
    const { reopen } = open(songs);
    reopen(repository(TEXT));
    expect(await field()).toHaveProperty("value", TEXT);
  });

  it("does not go back from where the user went while it saved", async () => {
    const songs = repository(TEXT);
    let saved: (song: LocalSong) => void = () => {};
    songs.save.mockReturnValue(new Promise((resolve) => (saved = resolve)));
    const onClose = vi.fn();
    const { onChanged, unmount } = open(songs, onClose);
    await type("G\n");
    fireEvent.click(button("Save"));
    unmount();
    saved(stored("G\n"));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("saves once while a save runs", async () => {
    const songs = repository(TEXT);
    songs.save.mockReturnValue(new Promise(() => {}));
    open(songs);
    await type("G\n");
    fireEvent.click(button("Save"));
    fireEvent.click(button("Save"));
    expect(songs.save).toHaveBeenCalledOnce();
  });

  it("keeps the text and says so when a change it has not shown is in the way", async () => {
    const songs = repository(TEXT);
    songs.save.mockResolvedValue(undefined);
    const { onChanged } = open(songs);
    await type("G\nМій ранок\n");
    fireEvent.click(button("Save"));
    await screen.findByText(
      "Not saved: this song was changed in another tab. Copy your text and open the song again.",
    );
    expect(await field()).toHaveProperty("value", "G\nМій ранок\n");
    expect(location.hash).toBe(routeHref(EDIT));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("keeps the text when the save fails", async () => {
    const songs = repository(TEXT);
    songs.save.mockRejectedValue(new Error("InvalidStateError"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    open(songs);
    await type("G\nМій ранок\n");
    fireEvent.click(button("Save"));
    await screen.findByText("This song could not be saved.");
    expect(await field()).toHaveProperty("value", "G\nМій ранок\n");
    // Saving again is still possible.
    expect(button("Save")).toHaveProperty("disabled", false);
  });

  it("saves nothing larger than GitHub takes, counting the bytes", async () => {
    const { songs } = open();
    // 131,073 letters, but 262,146 bytes.
    await type("я".repeat(128 * 1024 + 1));
    fireEvent.click(button("Save"));
    await screen.findByText("This song is too long to save: over 256 KB.");
    expect(songs.save).not.toHaveBeenCalled();
  });

  it("says when the song is not on this device", async () => {
    open(repository(null));
    await screen.findByText("This song is not on this device.");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(button("Save")).toHaveProperty("disabled", true);
  });
});

describe("leaving with changes not saved", () => {
  it("goes back without asking when nothing changed", async () => {
    open();
    await field();
    fireEvent.click(button("Cancel"));
    await waitFor(() => expect(location.hash).toBe(routeHref(SONG)));
    expect(confirm).not.toHaveBeenCalled();
  });

  it("asks first, and stays when told to", async () => {
    open();
    await type("G\n");
    fireEvent.click(button("Cancel"));
    go({ screen: "library" });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenCalledWith("Leave without saving your changes?");
    expect(location.hash).toBe(routeHref(EDIT));
    vi.mocked(confirm).mockReturnValue(true);
    fireEvent.click(button("Cancel"));
    await waitFor(() => expect(location.hash).toBe(routeHref(SONG)));
  });

  it("asks before the page is closed or reloaded", async () => {
    open();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      dispatchEvent(event);
      return event.defaultPrevented;
    };
    await field();
    expect(unload()).toBe(false);
    await type("G\n");
    expect(unload()).toBe(true);
    await type(TEXT);
    expect(unload()).toBe(false);
  });
});

describe("the text typed while the app is hidden", () => {
  beforeEach(() => localStorage.clear());
  const TYPED = "G\nМій ранок\n";

  it("is kept until the app shows again or the editor is left", async () => {
    const { unmount } = open();
    await field();
    show("hidden");
    expect(readUnsaved()).toBeNull();
    await type(TYPED);
    show("hidden");
    expect(readUnsaved()).toEqual({
      screen: "edit",
      seen: stored(TEXT),
      text: TYPED,
    });
    show("visible");
    expect(readUnsaved()).toBeNull();
    dispatchEvent(new Event("pagehide"));
    expect(readUnsaved()).toEqual(expect.objectContaining({ text: TYPED }));
    unmount();
    expect(readUnsaved()).toBeNull();
  });

  it("opens the editor again, saved over the song as it was opened", async () => {
    const kept = { screen: "edit", seen: stored(TEXT), text: TYPED } as const;
    keepUnsaved(kept);
    const { songs } = open(repository("C\nЗ GitHub\n"), undefined, kept);
    expect(await field()).toHaveProperty("value", TYPED);
    expect(songs.get).not.toHaveBeenCalled();
    expect(readUnsaved()).toBeNull();
    fireEvent.click(button("Cancel"));
    expect(confirm).toHaveBeenCalledOnce();
    fireEvent.click(button("Save"));
    await waitFor(() =>
      expect(songs.save).toHaveBeenCalledExactlyOnceWith(
        PATH,
        TYPED,
        stored(TEXT),
      ),
    );
  });

  it("opened without it, leaves it alone", async () => {
    const other = { ...stored(TEXT), path: "Інший гурт - Вечір.txt" };
    keepUnsaved({ screen: "edit", seen: other, text: TYPED });
    open();
    expect(await field()).toHaveProperty("value", TEXT);
    expect(readUnsaved()).toEqual(expect.objectContaining({ seen: other }));
  });
});
