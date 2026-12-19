import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSong } from "@/client/db";
import { readPrefs, setSongPrefs, songPrefs, writePrefs } from "@/client/prefs";
import type { Repository } from "@/client/repository";
import { type Kept, keepUnsaved, readUnsaved } from "@/client/unsaved";
import { type Draft, NEW_SONG } from "@/domain/new-song";
import { Toasts } from "../components/Toasts";
import { back, go, routeHref } from "../router";
import { NewSong } from "./NewSong";

const PATH = "Тестовий гурт - Ранок.txt";

// A new song is stored as asked, unless the test says otherwise.
function repository() {
  const create = vi.fn(
    async (path: string, text: string): Promise<LocalSong | undefined> => ({
      path,
      text,
      baseSha: null,
      state: "new",
      rev: 1,
      updatedAt: 0,
    }),
  );
  return { create } as unknown as Repository & { create: typeof create };
}

function open(
  draft: Draft = NEW_SONG,
  songs = repository(),
  kept: Kept<"new"> | null = null,
) {
  go({ screen: "new" });
  const onChanged = vi.fn();
  const onSaved = vi.fn((path: string) =>
    go({ screen: "song", path }, { replace: true }),
  );
  render(
    <Toasts>
      <NewSong
        songs={songs}
        draft={draft}
        kept={kept}
        onClose={() => back()}
        onChanged={onChanged}
        onSaved={onSaved}
      />
    </Toasts>,
  );
  return { songs, onChanged, onSaved };
}

const field = (name: string) => screen.getByRole("textbox", { name });
const fill = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
function show(state: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  history.replaceState(null, "", "/");
  localStorage.clear();
  vi.stubGlobal(
    "confirm",
    vi.fn(() => false),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a new song", () => {
  it("is made from what was filled in, then opened", async () => {
    const { songs, onChanged, onSaved } = open();
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "New song" }),
    );
    expect(field("Tags")).toHaveProperty("value", "new");
    fill("Artist", "Тестовий гурт");
    fill("Title", "Ранок");
    fill("Key", "Am");
    fill("Song text", "Am\nЇде віз\n");
    expect(field("Song text").getAttribute("wrap")).toBe("off");
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PATH));
    expect(songs.create).toHaveBeenCalledExactlyOnceWith(
      PATH,
      "Tags: new, ukrainian\nKey: Am\n\nAm\nЇде віз\n",
    );
    expect(onChanged).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
    expect(location.hash).toBe(routeHref({ screen: "song", path: PATH }));
  });

  it("leaves no key waiting from a song gone that had its name", async () => {
    writePrefs(setSongPrefs(readPrefs(), PATH, { key: "Bm" }));
    const { onSaved } = open();
    fill("Artist", "Тестовий гурт");
    fill("Title", "Ранок");
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PATH));
    expect(songPrefs(readPrefs(), PATH).key).toBeNull();
  });

  it("says what to fix, at the field to fix", async () => {
    const { songs } = open();
    const title = field("Title");
    // What a screen reader reads as the field takes the focus.
    const read = vi.fn(
      () =>
        document.getElementById(title.getAttribute("aria-describedby") ?? "")
          ?.textContent,
    );
    title.addEventListener("focus", read);
    save();
    expect(read).toHaveReturnedWith("Write a title.");
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(title);
    // An alert, so it is read also when the field has the focus already.
    expect(screen.getByRole("alert").textContent).toBe("Write a title.");

    fill("Title", "Ранок");
    expect(screen.queryByText("Write a title.")).toBeNull();
    fill("Key", "A minor");
    save();
    await screen.findByText("Write the key as a chord, like Am or F#.");
    expect(document.activeElement).toBe(field("Key"));
    expect(title.getAttribute("aria-invalid")).toBeNull();
    expect(songs.create).not.toHaveBeenCalled();
  });

  it("says when a song has the name already", async () => {
    const songs = repository();
    songs.create.mockResolvedValue(undefined);
    const { onSaved } = open(NEW_SONG, songs);
    fill("Title", "Ранок");
    save();
    await screen.findByText("There is already a song with this name.");
    expect(document.activeElement).toBe(field("Title"));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("keeps what was filled in when the save fails", async () => {
    const songs = repository();
    songs.create.mockRejectedValue(new Error("InvalidStateError"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    open(NEW_SONG, songs);
    fill("Title", "Ранок");
    save();
    await screen.findByText("This song could not be saved.");
    expect(field("Title")).toHaveProperty("value", "Ранок");
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("saves nothing larger than GitHub takes", async () => {
    const { songs } = open();
    fill("Title", "Ранок");
    fill("Song text", "я".repeat(128 * 1024 + 1));
    save();
    await screen.findByText("This song is too long to save: over 256 KB.");
    expect(songs.create).not.toHaveBeenCalled();
  });

  it("puts chords in chord mode, saving nothing until Save", () => {
    const { songs } = open();
    fill("Title", "Ранок");
    fill("Song text", "Ранок тихо");
    fireEvent.click(screen.getByRole("button", { name: "Chords" }));
    fireEvent.click(document.querySelector(`[data-column="6"]`)!);
    const picker = within(screen.getByRole("dialog"));
    fireEvent.click(
      within(picker.getByRole("group", { name: "Root" })).getByRole("button", {
        name: "C",
      }),
    );
    fireEvent.click(picker.getByRole("button", { name: "Put C" }));
    expect(songs.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Text" }));
    expect(field("Song text")).toHaveProperty("value", "      C\nРанок тихо");
  });

  it("starts from a song to copy or import, and saves it as it is", async () => {
    const draft = { ...NEW_SONG, title: "Ранок (2)", text: "G\nla\n" };
    const { songs } = open(draft);
    expect(field("Title")).toHaveProperty("value", "Ранок (2)");
    save();
    await waitFor(() =>
      expect(songs.create).toHaveBeenCalledWith(
        "Ранок (2).txt",
        "Tags: new, english\n\nG\nla\n",
      ),
    );
  });

  it("leaves at once when nothing was filled in", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(location.hash).toBe(""));
    expect(confirm).not.toHaveBeenCalled();
  });

  it("leaves with Esc and saves with Ctrl+S, typed in a field, once while saving", async () => {
    const { songs, onSaved } = open();
    fill("Title", "Ранок");
    fireEvent.keyDown(field("Title"), { key: "Escape" });
    expect(confirm).toHaveBeenCalledOnce();
    fireEvent.keyDown(field("Title"), { key: "s", ctrlKey: true });
    fireEvent.keyDown(field("Title"), { key: "s", ctrlKey: true });
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("Ранок.txt"));
    expect(songs.create).toHaveBeenCalledOnce();
  });

  it("asks before leaving what was filled in", () => {
    open();
    fill("Title", "Ранок");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(location.hash).toBe(routeHref({ screen: "new" }));
  });
});

describe("a new song typed while the app is hidden", () => {
  beforeEach(() => localStorage.clear());
  const COPY = { ...NEW_SONG, title: "Ранок", text: "Am\nРанок\n" };

  it("is kept with the form as it started, until the app shows again", () => {
    open(COPY);
    show("hidden");
    expect(readUnsaved()).toBeNull();
    fill("Artist", "Гурт");
    show("hidden");
    expect(readUnsaved()).toEqual({
      screen: "new",
      draft: COPY,
      form: { ...COPY, artist: "Гурт" },
    });
    show("visible");
    expect(readUnsaved()).toBeNull();
  });

  it("opens again as it was, asking before it is left while it differs from its start", async () => {
    const kept = {
      screen: "new",
      draft: COPY,
      form: { ...COPY, artist: "Гурт" },
    } as const;
    keepUnsaved(kept);
    open(NEW_SONG, repository(), kept);
    expect(field("Artist")).toHaveProperty("value", "Гурт");
    expect(field("Song text")).toHaveProperty("value", COPY.text);
    expect(readUnsaved()).toBeNull();
    const cancel = () =>
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    cancel();
    expect(confirm).toHaveBeenCalledOnce();
    fill("Artist", "");
    cancel();
    await waitFor(() => expect(location.hash).toBe(""));
    expect(confirm).toHaveBeenCalledOnce();
  });
});
