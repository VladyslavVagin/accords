import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LocalSong } from "@/client/db";
import { useSearch } from "./useSearch";

// A slice answers what slices gives, else indexes for real. false: songs are left, as for a
// slice that ran out of time.
const slices = vi.hoisted(() => vi.fn());

vi.mock("@/client/search-index", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/client/search-index")>();
  return {
    searchIndex: () => {
      const index = real.searchIndex();
      return {
        ...index,
        update: (songs: LocalSong[], until?: number) =>
          slices(songs, until) ?? index.update(songs, until),
      };
    },
  };
});

beforeEach(() => slices.mockReset());
afterEach(() => vi.useRealTimers());

const songs: LocalSong[] = [
  {
    path: "Ранок.txt",
    text: "Кава гріє руки\n",
    baseSha: "sha",
    state: "synced",
    rev: 1,
    updatedAt: 0,
  },
];

it("indexes the songs in slices while idle, before anything is typed", async () => {
  slices.mockReturnValueOnce(false);
  const { result } = renderHook(() => useSearch(songs, ""));
  expect(result.current).toBeNull();
  expect(slices).not.toHaveBeenCalled();
  await waitFor(() => expect(slices).toHaveBeenCalledTimes(2));
  expect(slices).toHaveBeenCalledWith(songs, expect.any(Number));
});

it("stops indexing once the list is gone", () => {
  vi.useFakeTimers();
  slices.mockReturnValue(false);
  const { unmount } = renderHook(() => useSearch(songs, ""));
  vi.advanceTimersToNextTimer();
  expect(slices).toHaveBeenCalledOnce();
  unmount();
  vi.advanceTimersToNextTimer();
  expect(slices).toHaveBeenCalledOnce();
});
