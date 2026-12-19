import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSong, SongState } from "@/client/db";
import { readPrefs, setSongPrefs, writePrefs } from "@/client/prefs";
import { draftOf, NEW_SONG } from "@/domain/new-song";
import { Toasts } from "../components/Toasts";
import { updatePrefs } from "../hooks/usePrefs";
import { Library } from "./Library";

const marked = vi.hoisted(() => vi.fn());
const read = vi.hoisted(() => vi.fn());

vi.mock("@/domain/search-text", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/domain/search-text")>();
  return {
    ...real,
    marks: (...args: Parameters<typeof real.marks>) => {
      marked();
      return real.marks(...args);
    },
  };
});

vi.mock("@/domain/filters", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/domain/filters")>();
  return {
    ...real,
    songFacts: (...args: Parameters<typeof real.songFacts>) => {
      read();
      return real.songFacts(...args);
    },
  };
});

const song = (path: string, state: SongState = "synced"): LocalSong => ({
  path,
  baseSha: null,
  text: "",
  state,
  rev: 1,
  updatedAt: 0,
});

const MORNING = "Тестовий гурт - Ранок.txt";
const GRACE = "John Newton - Amazing Grace.txt";
const AGAIN = "John Newton - Again.txt";
const songs = [song(MORNING), song(GRACE), song(AGAIN)];

// The app keeps the query, so it stays while a song is open.
function Searchable(
  props: Omit<ComponentProps<typeof Library>, "query" | "onQuery">,
) {
  const [query, setQuery] = useState("");
  return <Library {...props} query={query} onQuery={setQuery} />;
}

const type = (text: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Search songs" }), {
    target: { value: text },
  });

const headings = () =>
  screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
// The songs listed, not the link to the settings.
const songLinks = () =>
  screen.queryAllByRole("link").filter((link) => link.closest("li"));
const titles = () => songLinks().map((link) => link.firstChild!.textContent);

describe("Library", () => {
  beforeEach(() => localStorage.clear());

  it("lists the songs by title under their first letter, with a count", () => {
    render(<Searchable songs={songs} status="synced" />);
    expect(headings()).toEqual(["A", "Р"]);
    expect(titles()).toEqual(["Again", "Amazing Grace", "Ранок"]);
    expect(screen.getByText("3 songs")).toBeDefined();
  });

  it("groups by artist and remembers the choice", () => {
    render(<Searchable songs={songs} status="synced" />);
    fireEvent.change(screen.getByLabelText("Sort"), {
      target: { value: "artist" },
    });
    expect(headings()).toEqual(["John Newton", "Тестовий гурт"]);
    expect(readPrefs().sort).toBe("artist");
    // The heading names the artist, so the songs under it do not repeat it.
    expect(screen.getAllByText("John Newton")).toHaveLength(1);
  });

  it("puts the songs without an artist under their own heading", () => {
    writePrefs({ ...readPrefs(), sort: "artist" });
    render(
      <Searchable songs={[song(GRACE), song("Ballad.txt")]} status="synced" />,
    );
    expect(headings()).toEqual(["John Newton", "No artist"]);
  });

  it("puts the recently opened songs first", () => {
    writePrefs({ ...readPrefs(), sort: "recent", recent: [MORNING, GRACE] });
    render(<Searchable songs={songs} status="synced" />);
    expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
    expect(titles()).toEqual(["Ранок", "Amazing Grace", "Again"]);
  });

  it("marks the songs that are not uploaded and the ones in conflict", () => {
    render(
      <Searchable
        songs={[
          song(MORNING, "modified"),
          song(GRACE, "conflict"),
          song(AGAIN),
        ]}
        status="synced"
      />,
    );
    const link = (name: RegExp) => screen.getByRole("link", { name });
    expect(within(link(/Ранок/)).getByText("Not uploaded")).toBeDefined();
    expect(within(link(/Amazing/)).getByText("Conflict")).toBeDefined();
    expect(link(/Again/).textContent).toBe("AgainJohn Newton");
  });

  it.each([
    ["syncing", [], "Syncing…"],
    ["synced", [], "Synced"],
    ["synced", ["new"], "Synced · 1 song not uploaded"],
    ["offline", ["new", "modified"], "Offline · 2 songs not uploaded"],
    ["synced", ["conflict"], "Synced · 1 conflict"],
    [
      "offline",
      ["new", "conflict", "conflict"],
      "Offline · 1 song not uploaded · 2 conflicts",
    ],
    ["unavailable", [], "GitHub is not answering"],
    ["settings", [], "Check the app's GitHub settings"],
    ["login", [], "Log in to sync"],
    ["stopped", [], "Reload to sync"],
    [undefined, [], ""],
  ] as const)("says how the sync went: %s", (status, states, text) => {
    const list = states.map((state, i) => song(`Song ${i}.txt`, state));
    render(<Searchable songs={list} status={status} />);
    const line = screen.getByTestId("sync");
    expect(line.textContent).toBe(text);
    expect(line.getAttribute("aria-live")).toBe("polite");
  });

  // Syncs queue up, so a press while one runs only adds one; the button keeps the focus.
  it("syncs again on Refresh, also while a sync runs", () => {
    const refresh = vi.fn();
    render(<Searchable songs={songs} status="syncing" onRefresh={refresh} />);
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: "Refresh",
    });
    fireEvent.click(button);
    expect(refresh).toHaveBeenCalledOnce();
    expect(button.disabled).toBe(false);
  });

  it("has no Refresh when no sync can run", () => {
    render(<Searchable songs={songs} status="synced" />);
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
  });

  it("says when there are no songs yet", () => {
    render(<Searchable songs={[]} status="syncing" />);
    expect(screen.getByText("No songs yet.")).toBeDefined();
    expect(screen.getByText("0 songs")).toBeDefined();
  });

  describe("search", () => {
    afterEach(() => vi.unstubAllGlobals());

    const lyrics = (path: string, text: string) => ({ ...song(path), text });
    const list = [
      lyrics(MORNING, "Am\nРанок тихо стука у вікно\n"),
      lyrics(GRACE, "G\nAmazing grace! How sweet the sound\n"),
      song(AGAIN, "modified"),
    ];

    it("finds the songs while typing, with the words found marked", () => {
      render(<Searchable songs={list} status="synced" />);
      type("ран");
      expect(titles()).toEqual(["Ранок"]);
      expect(screen.getAllByRole("mark").map((m) => m.textContent)).toEqual([
        "Ранок",
        "Ранок",
      ]);
      expect(screen.getByText("1 of 3 songs").getAttribute("role")).toBe(
        "status",
      );
      expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
    });

    it("shows the lyric line found, and the artist also when sorted by artist", () => {
      writePrefs({ ...readPrefs(), sort: "artist" });
      render(<Searchable songs={list} status="synced" />);
      type("sweet");
      const link = songLinks()[0]!;
      expect(link.textContent).toBe(
        "Amazing GraceJohn NewtonAmazing grace! How sweet the sound",
      );
      expect(within(link).getByRole("mark").textContent).toBe("sweet");
    });

    // The box shows the letter at once; the list renders only with the songs found for it.
    it("renders the songs found once per letter typed", () => {
      render(<Searchable songs={list} status="synced" />);
      // The title, artist and lyric line of the one song found, each time.
      marked.mockClear();
      type("ра");
      expect(marked).toHaveBeenCalledTimes(3);
      marked.mockClear();
      type("ран");
      expect(marked).toHaveBeenCalledTimes(3);
      // A space or a capital finds the same songs, so the list stays.
      marked.mockClear();
      type("Ран ");
      expect(marked).not.toHaveBeenCalled();
    });

    it("keeps the badges in the results", () => {
      render(<Searchable songs={list} status="synced" />);
      type("again");
      expect(songLinks()[0]!.textContent).toContain("Not uploaded");
    });

    it("says when no song is found", () => {
      render(<Searchable songs={list} status="synced" />);
      type("zzz");
      expect(songLinks()).toEqual([]);
      expect(screen.getByText("No songs found.")).toBeDefined();
      expect(screen.getByText("0 of 3 songs")).toBeDefined();
    });

    it("lists every song again once the search is empty", () => {
      render(<Searchable songs={list} status="synced" />);
      type("ран");
      type(" ");
      expect(headings()).toEqual(["A", "Р"]);
      expect(screen.getByText("3 songs")).toBeDefined();
    });

    it("goes to the search with / or Ctrl+K, and with ↑ ↓ down the songs and back", () => {
      render(<Searchable songs={songs} status="synced" />);
      const box = screen.getByRole("searchbox", { name: "Search songs" });
      fireEvent.keyDown(document.body, { key: "/" });
      expect(document.activeElement).toBe(box);
      songLinks()[0]!.focus();
      fireEvent.keyDown(document.activeElement!, { key: "k", ctrlKey: true });
      expect(document.activeElement).toBe(box);
      const press = (key: string) =>
        fireEvent.keyDown(document.activeElement!, { key });
      press("ArrowDown");
      expect(document.activeElement).toBe(songLinks()[0]);
      press("ArrowDown");
      press("ArrowDown");
      press("ArrowDown");
      expect(document.activeElement).toBe(songLinks()[2]);
      press("ArrowUp");
      press("ArrowUp");
      press("ArrowUp");
      expect(document.activeElement).toBe(box);
      // The Sort list keeps its own arrows.
      const sort = screen.getByRole("combobox", { name: /Sort/ });
      sort.focus();
      press("ArrowDown");
      expect(document.activeElement).toBe(sort);
    });

    it("marks the song open beside it", () => {
      render(<Searchable songs={songs} status="synced" current={GRACE} />);
      expect(
        songLinks().map((link) => link.getAttribute("aria-current")),
      ).toEqual([null, "page", null]);
    });

    it("clears the search with ×, which shows only while there is one", () => {
      render(<Searchable songs={list} status="synced" />);
      const clear = () =>
        screen.queryByRole("button", { name: "Clear search" });
      expect(clear()).toBeNull();
      type("ран");
      expect(screen.getByText("1 of 3 songs")).toBeDefined();
      // A tap takes no focus from the box, so a phone keeps its keyboard up.
      expect(fireEvent.mouseDown(clear()!)).toBe(false);
      fireEvent.click(clear()!);
      expect(screen.getByRole("searchbox")).toHaveProperty("value", "");
      expect(screen.getByText("3 songs")).toBeDefined();
      expect(document.activeElement).toBe(screen.getByRole("searchbox"));
      expect(clear()).toBeNull();
    });

    // On a touch screen the keyboard goes, so the results show in full; with a mouse and a
    // keyboard the box keeps the focus.
    it.each([
      [true, false],
      [false, true],
    ])("leaves the box on Search on a touch screen: %s", (touch, kept) => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(pointer: coarse)" && touch,
      }));
      render(<Searchable songs={list} status="synced" />);
      const box = screen.getByRole("searchbox");
      box.focus();
      fireEvent.submit(box);
      expect(document.activeElement === box).toBe(kept);
    });
  });

  describe("filters", () => {
    const chip = (name: string) => screen.getByRole("button", { name });
    const pressed = (name: string) => chip(name).getAttribute("aria-pressed");

    it("shows only the favorites, and remembers the choice", () => {
      writePrefs({ ...readPrefs(), favorites: [GRACE] });
      render(<Searchable songs={songs} status="synced" />);
      // The star shows, and a screen reader says only the name.
      expect(chip("Favorites").textContent).toBe("★ Favorites");
      expect(pressed("Favorites")).toBe("false");
      fireEvent.click(chip("Favorites"));
      expect(titles()).toEqual(["Amazing Grace"]);
      expect(pressed("Favorites")).toBe("true");
      expect(screen.getByText("1 of 3 songs")).toBeDefined();
      expect(readPrefs().filters.favorites).toBe(true);
    });

    it("shows the songs opened lately and not uploaded, with each filter or both", () => {
      writePrefs({ ...readPrefs(), recent: [MORNING, GRACE] });
      const states = [
        song(MORNING),
        song(GRACE, "modified"),
        song(AGAIN, "conflict"),
      ];
      render(<Searchable songs={states} status="synced" />);
      fireEvent.click(chip("Recent"));
      expect(titles()).toEqual(["Amazing Grace", "Ранок"]);
      fireEvent.click(chip("Not uploaded"));
      expect(titles()).toEqual(["Amazing Grace"]);
      fireEvent.click(chip("Recent"));
      expect(titles()).toEqual(["Again", "Amazing Grace"]);
    });

    it("keeps the songs found that pass the filters", () => {
      writePrefs({ ...readPrefs(), favorites: [GRACE] });
      const texts = [
        { ...song(MORNING), text: "Ранок тихо\n" },
        { ...song(GRACE), text: "Amazing grace\n" },
        song(AGAIN),
      ];
      render(<Searchable songs={texts} status="synced" />);
      fireEvent.click(chip("Favorites"));
      type("ран");
      expect(screen.getByText("No songs found.")).toBeDefined();
      expect(screen.getByText("0 of 3 songs")).toBeDefined();
      type("amazing");
      expect(titles()).toEqual(["Amazing Grace"]);
    });

    // In two panes the song beside the list changes settings, as a pinch does many times.
    it("leaves the songs found alone when another setting changes", () => {
      writePrefs({ ...readPrefs(), favorites: [MORNING] });
      const texts = [{ ...song(MORNING), text: "Ранок тихо\n" }];
      render(<Searchable songs={texts} status="synced" />);
      fireEvent.click(chip("Favorites"));
      type("ран");
      marked.mockClear();
      act(() => updatePrefs((prefs) => ({ ...prefs, textSize: 20 })));
      act(() =>
        updatePrefs((prefs) =>
          setSongPrefs(prefs, MORNING, { scrollSpeed: 2 }),
        ),
      );
      expect(marked).not.toHaveBeenCalled();

      fireEvent.click(chip("Favorites"));
      marked.mockClear();
      act(() => updatePrefs((prefs) => ({ ...prefs, favorites: [] })));
      expect(marked).not.toHaveBeenCalled();
    });

    it("starts with the filters last chosen, and clears them all", () => {
      const filters = {
        ...readPrefs().filters,
        favorites: true,
        unsynced: true,
      };
      writePrefs({ ...readPrefs(), filters });
      render(<Searchable songs={songs} status="synced" />);
      expect(screen.getByText("No songs found.")).toBeDefined();
      fireEvent.click(chip("Clear filters"));
      expect(titles()).toEqual(["Again", "Amazing Grace", "Ранок"]);
      expect(screen.getByText("3 songs")).toBeDefined();
      expect(readPrefs().filters).toMatchObject({
        favorites: false,
        unsynced: false,
      });
      expect(
        screen.queryByRole("button", { name: "Clear filters" }),
      ).toBeNull();
      expect(document.activeElement).toBe(chip("Favorites"));
    });

    it("counts no songs found while there are none yet", () => {
      writePrefs({
        ...readPrefs(),
        filters: { ...readPrefs().filters, favorites: true },
      });
      render(<Searchable songs={[]} status="syncing" />);
      expect(screen.getByText("0 songs")).toBeDefined();
      expect(screen.getByText("No songs yet.")).toBeDefined();
      expect(screen.queryByText("No songs found.")).toBeNull();
    });
  });

  describe("artist, key and tags", () => {
    const chip = (name: string | RegExp) =>
      screen.getByRole("button", { name });
    const sheet = () => screen.getByRole("dialog");
    const choices = () =>
      within(sheet())
        .getAllByRole("checkbox")
        .map((box) => `${box.closest("label")!.textContent}`);
    const pick = (name: string) =>
      fireEvent.click(within(sheet()).getByRole("checkbox", { name }));
    const done = () =>
      fireEvent.click(within(sheet()).getByRole("button", { name: "Done" }));
    const texts = [
      { ...song(MORNING), text: "Key: Am\nTags: ukrainian\n\nAm\nla\n" },
      { ...song(GRACE), text: "Tags: English, christmas\n\nG\nla\n" },
      { ...song(AGAIN), text: "C\nla\n" },
    ];

    it("chooses artists in a sheet, each with its count", () => {
      render(<Searchable songs={texts} status="synced" />);
      fireEvent.click(chip("Artist"));
      expect(sheet().getAttribute("aria-labelledby")).toBeTruthy();
      expect(within(sheet()).getByRole("heading").textContent).toBe("Artist");
      expect(choices()).toEqual(["John Newton 2", "Тестовий гурт 1"]);
      pick("John Newton, 2 songs");
      expect(titles()).toEqual(["Again", "Amazing Grace"]);
      expect(screen.getByText("2 of 3 songs")).toBeDefined();
      expect(readPrefs().filters.artists).toEqual(["John Newton"]);
      done();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(chip("Artist: John Newton").getAttribute("aria-haspopup")).toBe(
        "dialog",
      );
      // Safari does not focus a chip tapped, so the focus would be lost.
      expect(document.activeElement).toBe(chip("Artist: John Newton"));
    });

    it("chooses keys, and tags with the songs left", () => {
      render(<Searchable songs={texts} status="synced" />);
      fireEvent.click(chip("Key"));
      expect(choices()).toEqual(["Am 1", "C 1", "G 1"]);
      pick("G, 1 song");
      pick("C, 1 song");
      done();
      expect(titles()).toEqual(["Again", "Amazing Grace"]);
      expect(chip("Key: 2")).toBeDefined();

      fireEvent.click(chip("Tags"));
      expect(choices()).toEqual(["christmas 1", "english 1"]);
      pick("english, 1 song");
      expect(titles()).toEqual(["Amazing Grace"]);
      expect(readPrefs().filters.tags).toEqual(["english"]);
    });

    it("counts the songs found, and keeps a choice with none left", () => {
      writePrefs({
        ...readPrefs(),
        filters: { ...readPrefs().filters, artists: ["Тестовий гурт"] },
      });
      render(<Searchable songs={texts} status="synced" />);
      type("newton");
      fireEvent.click(chip("Artist: Тестовий гурт"));
      expect(choices()).toEqual(["John Newton 2", "Тестовий гурт 0"]);
      pick("Тестовий гурт, 0 songs");
      expect(choices()).toEqual(["John Newton 2"]);
    });

    it("closes the sheet with Escape or a tap beside it", () => {
      render(<Searchable songs={texts} status="synced" />);
      fireEvent.click(chip("Tags"));
      // What the browser does on Escape.
      act(() => sheet().dispatchEvent(new Event("close")));
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.click(chip("Tags"));
      fireEvent.click(within(sheet()).getByRole("heading"));
      expect(screen.getByRole("dialog")).toBeDefined();
      // A text selected from inside the sheet may end beside it.
      fireEvent.pointerDown(within(sheet()).getByRole("heading"));
      fireEvent.click(sheet());
      expect(screen.getByRole("dialog")).toBeDefined();
      fireEvent.pointerDown(sheet());
      fireEvent.click(sheet());
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    // The facts are kept between the tests too, so these songs have texts of their own.
    it("reads each song once, also on the way back from a song", () => {
      const once = texts.map((song) => ({ ...song, text: `${song.text}once` }));
      const { unmount } = render(<Searchable songs={once} status="synced" />);
      unmount();
      render(<Searchable songs={once} status="synced" />);
      fireEvent.click(chip("Key"));
      expect(read).toHaveBeenCalledTimes(3);
    });

    it("forgets the songs gone from the list", () => {
      const gone = texts.map((song) => ({ ...song, text: `${song.text}gone` }));
      const { rerender } = render(<Searchable songs={gone} status="synced" />);
      rerender(<Searchable songs={gone.slice(1)} status="synced" />);
      read.mockClear();
      rerender(<Searchable songs={gone} status="synced" />);
      expect(read).toHaveBeenCalledTimes(1);
    });

    it("reads a song again once its text changes", () => {
      const keys = () => {
        fireEvent.click(chip("Key"));
        const shown = choices();
        done();
        return shown;
      };
      const { rerender } = render(<Searchable songs={texts} status="synced" />);
      const changed = [texts[0]!, texts[1]!, { ...texts[2]!, text: "D\nla\n" }];
      rerender(<Searchable songs={changed} status="synced" />);
      expect(keys()).toEqual(["Am 1", "D 1", "G 1"]);
    });

    it("clears them with the other filters", () => {
      writePrefs({
        ...readPrefs(),
        filters: { ...readPrefs().filters, keys: ["Am"], tags: ["ukrainian"] },
      });
      render(<Searchable songs={texts} status="synced" />);
      expect(titles()).toEqual(["Ранок"]);
      fireEvent.click(chip("Clear filters"));
      expect(titles()).toEqual(["Again", "Amazing Grace", "Ранок"]);
      expect(readPrefs().filters).toMatchObject({ keys: [], tags: [] });
    });
  });
});

describe("new songs", () => {
  afterEach(() => vi.restoreAllMocks());

  const add = (item: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    fireEvent.click(screen.getByRole("button", { name: item }));
  };
  const file = () =>
    document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const choose = (chosen: File) =>
    fireEvent.change(file(), { target: { files: [chosen] } });

  it("starts a new song from +", () => {
    const onNew = vi.fn();
    render(<Searchable songs={songs} status="synced" onNew={onNew} />);
    add("New song");
    expect(onNew).toHaveBeenCalledExactlyOnceWith(NEW_SONG);
  });

  it("imports a .txt file, also one in Windows-1251", async () => {
    const onNew = vi.fn();
    const pick = vi
      .spyOn(HTMLInputElement.prototype, "click")
      .mockImplementation(() => {});
    render(<Searchable songs={songs} status="synced" onNew={onNew} />);
    add("Import .txt");
    expect(pick).toHaveBeenCalledOnce();
    expect(file().accept).toBe(".txt,text/plain");
    // "Ранок" in Windows-1251.
    const ranok = new Uint8Array([0xd0, 0xe0, 0xed, 0xee, 0xea]);
    choose(new File([ranok], "Тестовий гурт - Пісня.txt"));
    await waitFor(() =>
      expect(onNew).toHaveBeenCalledExactlyOnceWith(
        draftOf("Тестовий гурт - Пісня.txt", "Ранок"),
      ),
    );
  });

  it("says when a file is too large for a song, or cannot be read", async () => {
    const onNew = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Toasts>
        <Searchable songs={songs} status="synced" onNew={onNew} />
      </Toasts>,
    );
    choose(new File(["я".repeat(600_000)], "Big.txt"));
    await screen.findByText("This file is too large for a song.");
    const broken = new File(["la"], "Broken.txt");
    vi.spyOn(broken, "arrayBuffer").mockRejectedValue(
      new DOMException("", "NotReadableError"),
    );
    choose(broken);
    await screen.findByText("This file could not be read.");
    expect(onNew).not.toHaveBeenCalled();
  });
});
