import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSong, SongState } from "@/client/db";
import { readPrefs, writePrefs } from "@/client/prefs";
import { Library } from "./Library";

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

const headings = () =>
  screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
const titles = () =>
  screen.getAllByRole("link").map((link) => link.firstChild!.textContent);

describe("Library", () => {
  beforeEach(() => localStorage.clear());

  it("lists the songs by title under their first letter, with a count", () => {
    render(<Library songs={songs} status="synced" />);
    expect(headings()).toEqual(["A", "Р"]);
    expect(titles()).toEqual(["Again", "Amazing Grace", "Ранок"]);
    expect(screen.getByText("3 songs")).toBeDefined();
  });

  it("groups by artist and remembers the choice", () => {
    render(<Library songs={songs} status="synced" />);
    fireEvent.change(screen.getByLabelText("Sort"), {
      target: { value: "artist" },
    });
    expect(headings()).toEqual(["John Newton", "Тестовий гурт"]);
    expect(readPrefs().sort).toBe("artist");
    // The heading names the artist, so the songs under it do not repeat it.
    expect(screen.getAllByText("John Newton")).toHaveLength(1);
  });

  it("puts the recently opened songs first", () => {
    writePrefs({ ...readPrefs(), sort: "recent", recent: [MORNING, GRACE] });
    render(<Library songs={songs} status="synced" />);
    expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
    expect(titles()).toEqual(["Ранок", "Amazing Grace", "Again"]);
  });

  it("marks the songs that are not uploaded and the ones in conflict", () => {
    render(
      <Library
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
    ["unavailable", [], "GitHub is not answering"],
    ["login", [], "Log in to sync"],
    ["stopped", [], "Reload to sync"],
    [undefined, [], ""],
  ] as const)("says how the sync went: %s", (status, states, text) => {
    const list = states.map((state, i) => song(`Song ${i}.txt`, state));
    render(<Library songs={list} status={status} />);
    expect(screen.getByTestId("sync").textContent).toBe(text);
  });

  it("syncs again on Refresh, but not while a sync runs", () => {
    const refresh = vi.fn();
    const { rerender } = render(
      <Library songs={songs} status="synced" onRefresh={refresh} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(refresh).toHaveBeenCalledOnce();
    rerender(<Library songs={songs} status="syncing" onRefresh={refresh} />);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Refresh" })
        .disabled,
    ).toBe(true);
  });

  it("has no Refresh when no sync can run", () => {
    render(<Library songs={songs} status="synced" />);
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
  });

  it("says when there are no songs yet", () => {
    render(<Library songs={[]} status="syncing" />);
    expect(screen.getByText("No songs yet.")).toBeDefined();
    expect(screen.getByText("0 songs")).toBeDefined();
  });
});
