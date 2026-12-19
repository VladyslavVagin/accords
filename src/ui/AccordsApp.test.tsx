import "fake-indexeddb/auto";
import { forceCloseDatabase, IDBFactory } from "fake-indexeddb";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { openDB, unwrap } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, login } from "@/client/api-client";
import { type Db, type LocalSong, openDb } from "@/client/db";
import { keepStorage } from "@/client/platform";
import { readPrefs, writePrefs } from "@/client/prefs";
import { sync, type SyncResult } from "@/client/sync-engine";
import { keepUnsaved, readUnsaved } from "@/client/unsaved";
import { NEW_SONG } from "@/domain/new-song";
import { AccordsApp } from "./AccordsApp";
import { updatePrefs } from "./hooks/usePrefs";
import { back, routeHref } from "./router";

vi.mock("@/client/sync-engine", async (original) => ({
  ...(await original()),
  sync: vi.fn(),
}));
vi.mock("@/client/api-client", async (original) => ({
  ...(await original()),
  login: vi.fn(),
}));
vi.mock("@/client/platform", () => ({
  keepStorage: vi.fn(),
  keepScreenOn: () => () => {},
}));
vi.mock("@/client/db", async (original) => {
  const db = await original<typeof import("@/client/db")>();
  return { ...db, openDb: vi.fn(db.openDb) };
});

const PATH = "Тестовий гурт - Ранок.txt";
const song: LocalSong = {
  path: PATH,
  baseSha: "a".repeat(40),
  text: "Am\nРанок настав\n",
  state: "synced",
  rev: 1,
  updatedAt: 0,
};

let db: Db;

function screenWidth(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width >= Number(/(\d+)px/.exec(query)![1]),
    addEventListener() {},
    removeEventListener() {},
  }));
}

beforeEach(async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  screenWidth(390);
  history.replaceState(null, "", "/");
  localStorage.clear();
  vi.mocked(sync).mockResolvedValue("synced");
  db = await openDb();
  await db.put("songs", song);
  vi.mocked(openDb).mockClear();
});

afterEach(() => {
  db.close();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const songLink = () => screen.findByRole("link", { name: /Ранок/ });
const field = (name: string) => screen.findByRole("textbox", { name });
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), {
    target: { value },
  });
function add(item: string) {
  fireEvent.click(screen.getByRole("button", { name: "Add song" }));
  fireEvent.click(screen.getByRole("button", { name: item }));
}

describe("logging in", () => {
  it("asks for the password when the server wants it, then shows the songs", async () => {
    await db.delete("songs", PATH);
    vi.mocked(sync).mockResolvedValueOnce("login");
    render(<AccordsApp />);
    fireEvent.change(await screen.findByLabelText("Password"), {
      target: { value: "secret" },
    });
    await db.put("songs", song);
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    await songLink();
    expect(login).toHaveBeenCalledWith("secret");
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it("waits for the sync after Log in before showing the songs", async () => {
    vi.mocked(sync).mockResolvedValueOnce("login");
    render(<AccordsApp />);
    fireEvent.change(await screen.findByLabelText("Password"), {
      target: { value: "secret" },
    });
    let answer!: (result: SyncResult) => void;
    vi.mocked(sync).mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    const busy = await screen.findByRole("button", { name: "Logging in…" });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    await act(async () => answer("synced"));
    await songLink();
  });

  it("says when the server still asks for a login after Log in", async () => {
    vi.mocked(sync).mockResolvedValue("login");
    render(<AccordsApp />);
    fireEvent.change(await screen.findByLabelText("Password"), {
      target: { value: "secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The login did not stay. Allow cookies for this site and try again.",
    );
    expect(screen.getByRole("button", { name: "Log in" })).toBeDefined();
  });

  it("says why the login failed", async () => {
    vi.mocked(sync).mockResolvedValue("login");
    vi.mocked(login).mockRejectedValue(new ApiError(401, "Wrong password."));
    render(<AccordsApp />);
    fireEvent.change(await screen.findByLabelText("Password"), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Wrong password.",
    );
    expect(screen.getByLabelText("Password")).toBeDefined();
  });

  it("keeps the password being typed while a sync runs", async () => {
    vi.mocked(sync).mockResolvedValue("login");
    render(<AccordsApp />);
    fireEvent.change(await screen.findByLabelText("Password"), {
      target: { value: "secret" },
    });
    let answer!: (result: SyncResult) => void;
    vi.mocked(sync).mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    act(() => window.dispatchEvent(new Event("online")));
    expect(sync).toHaveBeenCalledTimes(2);
    const typed = () =>
      screen.getByLabelText<HTMLInputElement>("Password").value;
    expect(typed()).toBe("secret");
    await act(async () => answer("login"));
    expect(typed()).toBe("secret");
  });

  it("shows the login beside an open song on a desktop", async () => {
    screenWidth(1280);
    vi.mocked(sync).mockResolvedValue("login");
    history.replaceState(null, "", routeHref({ screen: "song", path: PATH }));
    render(<AccordsApp />);
    await screen.findByLabelText("Password");
    expect(screen.getByRole("heading", { name: "Ранок" })).toBeDefined();
    expect(document.title).toBe("Ранок – Accords");
  });

  it("gives the login the whole window on a desktop", async () => {
    screenWidth(1280);
    vi.mocked(sync).mockResolvedValue("login");
    render(<AccordsApp />);
    await screen.findByLabelText("Password");
    expect(screen.queryByText("Choose a song.")).toBeNull();
  });

  it("keeps the open song in front when the login runs out", async () => {
    vi.mocked(sync).mockResolvedValue("login");
    history.replaceState(null, "", routeHref({ screen: "song", path: PATH }));
    render(<AccordsApp />);
    await screen.findByRole("heading", { name: "Ранок" });
    await waitFor(() => expect(sync).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await screen.findByLabelText("Password");
  });
});

describe("moving between screens", () => {
  it("opens a song from the library and goes back", async () => {
    render(<AccordsApp />);
    fireEvent.click(await songLink());
    const title = await screen.findByRole("heading", { name: "Ранок" });
    expect(title.tagName).toBe("H1");
    expect(location.hash).toBe(routeHref({ screen: "song", path: PATH }));
    // A screen reader announces the new screen.
    expect(document.activeElement).toBe(title);
    expect(document.title).toBe("Ранок – Accords");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    const library = await screen.findByRole("heading", { name: "Songs" });
    expect(screen.queryByRole("heading", { name: "Ранок" })).toBeNull();
    expect(document.activeElement).toBe(library);
    expect(document.title).toBe("Accords");
  });

  it.each([routeHref({ screen: "song", path: PATH }), "#/settings"])(
    "goes back to the library's address from %s opened by its address",
    async (hash) => {
      history.replaceState(null, "", `/${hash}`);
      render(<AccordsApp />);
      fireEvent.click(await screen.findByRole("button", { name: /Back/ }));
      await songLink();
      expect(location.hash).toBe("#/");
    },
  );

  it("keeps the search when coming back from a song found", async () => {
    render(<AccordsApp />);
    await songLink();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "ран" },
    });
    fireEvent.click(await songLink());
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));
    expect(await screen.findByRole("searchbox")).toHaveProperty("value", "ран");
    expect(screen.getByText("1 of 1 song")).toBeDefined();
  });

  it("leaves Ctrl and Cmd clicks to the browser, for a new tab", async () => {
    render(<AccordsApp />);
    const link = await songLink();
    for (const key of [{ ctrlKey: true }, { metaKey: true }]) {
      const click = createEvent.click(link, key);
      fireEvent(link, click);
      expect(click.defaultPrevented).toBe(false);
    }
    const click = createEvent.click(link);
    fireEvent(link, click);
    expect(click.defaultPrevented).toBe(true);
  });

  it("shows the open song again after a refresh", async () => {
    history.replaceState(null, "", routeHref({ screen: "song", path: PATH }));
    render(<AccordsApp />);
    await screen.findByText(/Ранок настав/);
    expect(screen.getByRole("heading", { name: "Ранок" })).toBeDefined();
  });

  it("edits a song, then shows it saved and uploads it", async () => {
    render(<AccordsApp />);
    fireEvent.click(await songLink());
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const text = await screen.findByRole("textbox", { name: "Song text" });
    expect(document.title).toBe("Ранок – Accords");
    fireEvent.change(text, { target: { value: "G\nНовий ранок\n" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Новий ранок");
    expect(location.hash).toBe(routeHref({ screen: "song", path: PATH }));
    expect(await db.get("songs", PATH)).toMatchObject({ state: "modified" });
    await waitFor(() => expect(sync).toHaveBeenCalledTimes(2));
  });

  it("makes a new song from + and opens it, Back going to the list", async () => {
    render(<AccordsApp />);
    await songLink();
    add("New song");
    await screen.findByRole("heading", { name: "New song" });
    expect(document.title).toBe("New song – Accords");
    fill("Title", "Вечір");
    fill("Song text", "Em\nВечір\n");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Вечір" });
    expect(location.hash).toBe(
      routeHref({ screen: "song", path: "Вечір.txt" }),
    );
    expect(await db.get("songs", "Вечір.txt")).toMatchObject({
      state: "new",
      text: "Tags: new, ukrainian\n\nEm\nВечір\n",
    });
    await waitFor(() => expect(sync).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await screen.findByRole("link", { name: /Вечір/ });
  });

  it("makes a copy of a song", async () => {
    render(<AccordsApp />);
    fireEvent.click(await songLink());
    fireEvent.click(await screen.findByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    expect(await field("Title")).toHaveProperty("value", "Ранок (2)");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Ранок (2)" });
    expect(
      await db.get("songs", "Тестовий гурт - Ранок (2).txt"),
    ).toMatchObject({ text: "Tags: new\n\nAm\nРанок настав\n" });
  });

  it("asks before + starts the form again over what was filled in", async () => {
    screenWidth(1440);
    render(<AccordsApp />);
    await songLink();
    add("New song");
    fill("Title", "Вечір");
    vi.stubGlobal(
      "confirm",
      vi.fn(() => false),
    );
    add("New song");
    expect(confirm).toHaveBeenCalledOnce();
    expect(await field("Title")).toHaveProperty("value", "Вечір");
    vi.mocked(confirm).mockReturnValue(true);
    add("New song");
    await waitFor(async () =>
      expect(await field("Title")).toHaveProperty("value", ""),
    );
  });

  it.each([
    [
      "the editor",
      { screen: "edit", seen: song, text: "G\nМій ранок\n" },
      "Song text",
      "G\nМій ранок\n",
      { screen: "song", path: PATH },
    ],
    [
      "the New song form",
      { screen: "new", draft: NEW_SONG, form: { ...NEW_SONG, title: "Вечір" } },
      "Title",
      "Вечір",
      { screen: "library" },
    ],
  ] as const)(
    "opens %s again with what was typed when the app was closed in the background",
    async (_, kept, name, value, closed) => {
      keepUnsaved(kept);
      vi.stubGlobal(
        "confirm",
        vi.fn(() => true),
      );
      render(<AccordsApp />);
      expect(await field(name)).toHaveProperty("value", value);
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(confirm).toHaveBeenCalledOnce();
      expect(location.hash).toBe(routeHref(closed));
    },
  );

  it("leaves what another tab kept to it: a screen opened later starts as asked", async () => {
    render(<AccordsApp />);
    await songLink();
    keepUnsaved({
      screen: "new",
      draft: NEW_SONG,
      form: { ...NEW_SONG, title: "Вечір" },
    });
    add("New song");
    expect(await field("Title")).toHaveProperty("value", "");
  });

  it("starts a new form as asked, over one opened again", async () => {
    screenWidth(1200);
    keepUnsaved({
      screen: "new",
      draft: NEW_SONG,
      form: { ...NEW_SONG, title: "Вечір" },
    });
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    render(<AccordsApp />);
    expect(await field("Title")).toHaveProperty("value", "Вечір");
    add("New song");
    expect(confirm).toHaveBeenCalledOnce();
    await waitFor(async () =>
      expect(await field("Title")).toHaveProperty("value", ""),
    );
  });

  it("opened at another address, leaves what was kept for the next start", async () => {
    const kept = { screen: "edit", seen: song, text: "Мій ранок" } as const;
    keepUnsaved(kept);
    history.replaceState(null, "", routeHref({ screen: "song", path: PATH }));
    render(<AccordsApp />);
    await screen.findByRole("button", { name: "Edit" });
    expect(location.hash).toBe(routeHref({ screen: "song", path: PATH }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(await field("Song text")).toHaveProperty("value", song.text);
    expect(readUnsaved()).toEqual(kept);
  });

  it("goes back to the song from an editor opened by its address", async () => {
    history.replaceState(null, "", routeHref({ screen: "edit", path: PATH }));
    render(<AccordsApp />);
    await screen.findByRole("textbox", { name: "Song text" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByText(/Ранок настав/);
  });

  it("says when the song is not on this device", async () => {
    history.replaceState(
      null,
      "",
      routeHref({ screen: "song", path: "Нема.txt" }),
    );
    render(<AccordsApp />);
    await screen.findByText("This song is not on this device.");
  });

  it("shows the library and the song side by side from 1024 px", async () => {
    screenWidth(1280);
    render(<AccordsApp />);
    await screen.findByText("Choose a song.");
    fireEvent.click(await songLink());
    await screen.findByRole("heading", { name: "Ранок" });
    expect(screen.getByRole("heading", { name: "Songs" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(document.title).toBe("Ранок – Accords");
    await act(async () => back());
    await screen.findByText("Choose a song.");
    expect(document.title).toBe("Accords");
  });

  it("closes a deleted song in two panes: the list takes the focus, and Back skips it", async () => {
    screenWidth(1280);
    vi.stubGlobal("confirm", () => true);
    render(<AccordsApp />);
    fireEvent.click(await songLink());
    await screen.findByText(/Ранок настав/);
    // The sync after the delete never ends, so the list must follow the change by itself.
    vi.mocked(sync).mockReturnValue(new Promise(() => {}));
    const entries = history.length;
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await screen.findByText("Choose a song.");
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Songs" }),
    );
    expect(location.hash).toBe(routeHref({ screen: "library" }));
    expect(history.length).toBe(entries);
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: /Ранок/ })).toBeNull(),
    );
  });

  it("gives the list the focus when the form beside it is left", async () => {
    screenWidth(1440);
    render(<AccordsApp />);
    await songLink();
    add("New song");
    await screen.findByRole("heading", { name: "New song" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByText("Choose a song.");
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Songs" }),
    );
  });

  it("gives the focus to the login when the song beside it closes", async () => {
    screenWidth(1280);
    vi.stubGlobal("confirm", () => true);
    vi.mocked(sync).mockResolvedValue("login");
    history.replaceState(null, "", routeHref({ screen: "song", path: PATH }));
    render(<AccordsApp />);
    await screen.findByText(/Ранок настав/);
    await screen.findByLabelText("Password");
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const title = screen.getByRole("heading", { name: "Accords" });
    await waitFor(() => expect(document.activeElement).toBe(title));
    // The test DOM focuses any element; a browser only one that can take the focus.
    expect(title.getAttribute("tabindex")).toBe("-1");
  });

  it("shows the songs each later sync brings", async () => {
    render(<AccordsApp />);
    await songLink();
    await db.put("songs", { ...song, path: "John Newton - Amazing Grace.txt" });
    act(() => window.dispatchEvent(new Event("online")));
    await screen.findByRole("link", { name: /Amazing Grace/ });
  });
});

describe("the frame", () => {
  it("uses the theme chosen in the settings", async () => {
    writePrefs({ ...readPrefs(), theme: "dark" });
    render(<AccordsApp />);
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("dark"),
    );
    act(() => updatePrefs((prefs) => ({ ...prefs, theme: "light" })));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("shows the sync while it runs, and syncs again on Refresh", async () => {
    let answer!: (result: SyncResult) => void;
    vi.mocked(sync).mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    render(<AccordsApp />);
    const status = await screen.findByText("Syncing…");
    await act(async () => answer("offline"));
    expect(status.textContent).toBe("Offline");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(status.textContent).toBe("Synced"));
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it("opens Settings from the library, to download every song again", async () => {
    render(<AccordsApp />);
    await songLink();
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Settings" }),
    ).toBeDefined();
    expect(location.hash).toBe("#/settings");
    expect(document.title).toBe("Settings – Accords");
    fireEvent.click(
      screen.getByRole("button", { name: "Download all songs again" }),
    );
    expect(
      await screen.findByText("Every song was downloaded again."),
    ).toBeDefined();
    expect(sync).toHaveBeenLastCalledWith(expect.anything(), { again: true });
    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    await songLink();
  });

  it("makes each key change kept here as steps the key it played, before the first sync", async () => {
    localStorage.setItem(
      "accords.prefs",
      JSON.stringify({ songs: { [PATH]: { transpose: 2 } } }),
    );
    let chosen: string | null | undefined;
    vi.mocked(sync).mockImplementationOnce(async () => {
      chosen = readPrefs().songs[PATH]?.key;
      return "synced";
    });
    render(<AccordsApp />);
    await songLink();
    expect(chosen).toBe("Bm");
  });

  it("opens songs also when the browser keeps no settings, or refuses to change them", async () => {
    const steps = { songs: { [PATH]: { transpose: 2 } } };
    vi.stubGlobal("localStorage", {
      getItem: (key: string) =>
        key === "accords.prefs" ? JSON.stringify(steps) : null,
      setItem() {
        throw new DOMException("full", "QuotaExceededError");
      },
    });
    render(<AccordsApp />);
    fireEvent.click(await songLink());
    await screen.findByRole("heading", { name: "Ранок" });
  });

  it("says Reload to sync once the songs are closed, also while a sync runs", async () => {
    vi.mocked(sync).mockImplementationOnce(() => new Promise(() => {}));
    render(<AccordsApp />);
    await screen.findByText("Syncing…");
    (await openDB("accords", 2)).close();
    await screen.findByText("Reload to sync");
  });

  it("remembers the songs opened, newest first", async () => {
    render(<AccordsApp />);
    fireEvent.click(await songLink());
    await screen.findByRole("heading", { name: "Ранок" });
    expect(readPrefs().recent).toEqual([PATH]);
  });

  it("asks the browser to keep the songs once the first sync worked", async () => {
    vi.mocked(sync).mockResolvedValueOnce("offline");
    render(<AccordsApp />);
    await waitFor(() => expect(sync).toHaveBeenCalledOnce());
    expect(keepStorage).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(keepStorage).toHaveBeenCalledOnce());
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(sync).toHaveBeenCalledTimes(3));
    expect(keepStorage).toHaveBeenCalledOnce();
  });

  it("keeps showing the songs when a sync fails unexpectedly", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(sync).mockRejectedValue(new Error("broken"));
    render(<AccordsApp />);
    await songLink();
    await waitFor(() => expect(console.error).toHaveBeenCalled());
  });

  it("offers a reload when a newer version takes over the songs", async () => {
    render(<AccordsApp />);
    await songLink();
    (await openDB("accords", 2)).close();
    const toast = await screen.findByText(/Accords was updated in another tab/);
    expect(toast.closest("[role=status]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Reload" })).toBeDefined();
    act(() => window.dispatchEvent(new Event("online")));
    expect(sync).toHaveBeenCalledOnce();
    expect(screen.getByTestId("sync").textContent).toBe("Reload to sync");
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
  });

  it("offers a reload when a newer version already changed the songs", async () => {
    vi.mocked(openDb).mockRejectedValueOnce(
      new DOMException("older version", "VersionError"),
    );
    render(<AccordsApp />);
    await screen.findByRole("button", { name: "Reload" });
  });

  it("opens the songs again when the browser drops them", async () => {
    render(<AccordsApp />);
    await songLink();
    const opened = await vi.mocked(openDb).mock.results[0]!.value;
    // fake-indexeddb types it with the class where it means a connection.
    forceCloseDatabase(unwrap(opened) as never);
    await waitFor(() => expect(openDb).toHaveBeenCalledTimes(2));
    fireEvent.click(await songLink());
    await screen.findByText(/Ранок настав/);
  });

  it("keeps the open song and offers a reload when the songs cannot be opened again", async () => {
    history.replaceState(null, "", routeHref({ screen: "song", path: PATH }));
    render(<AccordsApp />);
    await screen.findByText(/Ранок настав/);
    const opened = await vi.mocked(openDb).mock.results[0]!.value;
    vi.mocked(openDb).mockRejectedValueOnce(
      new DOMException("Connection lost", "UnknownError"),
    );
    const unlistens = vi.spyOn(window, "removeEventListener");
    // fake-indexeddb types it with the class where it means a connection.
    forceCloseDatabase(unwrap(opened) as never);
    await screen.findByRole("button", { name: "Reload" });
    expect(screen.getByText(/Ранок настав/)).toBeDefined();
    expect(screen.queryByText(/cannot keep songs/)).toBeNull();
    // The app stops listening in an effect, which can run a moment after the toast shows.
    await waitFor(() =>
      expect(unlistens).toHaveBeenCalledWith("online", expect.any(Function)),
    );
    unlistens.mockRestore();
    act(() => window.dispatchEvent(new Event("online")));
    expect(sync).toHaveBeenCalledOnce();
  });

  it("shows the saved songs instead of the login once only a reload can help", async () => {
    vi.mocked(sync).mockResolvedValue("login");
    render(<AccordsApp />);
    await screen.findByLabelText("Password");
    (await openDB("accords", 2)).close();
    await screen.findByRole("button", { name: "Reload" });
    await songLink();
    expect(screen.queryByLabelText("Password")).toBeNull();
  });

  it("shows both panes instead of the login once only a reload can help, on a desktop", async () => {
    screenWidth(1280);
    vi.mocked(sync).mockResolvedValue("login");
    render(<AccordsApp />);
    await screen.findByLabelText("Password");
    (await openDB("accords", 2)).close();
    await screen.findByText("Choose a song.");
    expect(screen.getByRole("link", { name: /Ранок/ })).toBeDefined();
  });

  it("says when this browser cannot keep songs", async () => {
    vi.mocked(openDb).mockRejectedValueOnce(new Error("blocked"));
    render(<AccordsApp />);
    const message = await screen.findByText(
      /Accords cannot keep songs in this browser/,
    );
    expect(message.closest("main")).not.toBeNull();
  });
});
