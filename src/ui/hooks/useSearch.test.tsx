import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { LocalSong } from "@/client/db";
import { useSearch } from "./useSearch";

const slices = vi.hoisted(() => vi.fn());

// The first slice answers that songs are left, as a slice that ran out of time does.
vi.mock("@/client/search-index", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/client/search-index")>();
  return {
    searchIndex: () => {
      const index = real.searchIndex();
      return {
        ...index,
        update: (songs: LocalSong[], until?: number) => {
          slices(songs, until);
          return slices.mock.calls.length > 1 && index.update(songs, until);
        },
      };
    },
  };
});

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
  const { result } = renderHook(() => useSearch(songs, ""));
  expect(result.current).toBeNull();
  expect(slices).not.toHaveBeenCalled();
  await waitFor(() => expect(slices).toHaveBeenCalledTimes(2));
  expect(slices).toHaveBeenCalledWith(songs, expect.any(Number));
});
