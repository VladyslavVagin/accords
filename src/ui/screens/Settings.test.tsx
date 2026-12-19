import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, logout } from "@/client/api-client";
import type { LocalSong } from "@/client/db";
import { readPrefs } from "@/client/prefs";
import type { Repository } from "@/client/repository";
import type { SyncResult } from "@/client/sync-engine";
import { Toasts } from "../components/Toasts";
import { updatePrefs } from "../hooks/usePrefs";
import { Settings } from "./Settings";

vi.mock("@/client/api-client", async (original) => ({
  ...(await original()),
  logout: vi.fn(),
}));

const waiting = (count: number) =>
  Array.from({ length: count }, () => ({}) as LocalSong);

function open({
  outbox = 0,
  onDownload = vi.fn(async (): Promise<SyncResult> => "synced"),
} = {}) {
  const songs = {
    outbox: vi.fn(async () => waiting(outbox)),
    clear: vi.fn(async () => {}),
  };
  render(
    <Toasts>
      <Settings
        songs={songs as unknown as Repository}
        onDownload={onDownload}
      />
    </Toasts>,
  );
  return { songs, onDownload };
}

const button = (name: string) => screen.getByRole("button", { name });
const downloaded = () =>
  within(screen.getByRole("group", { name: "Songs" })).getByRole("status")
    .textContent;

let reload: (url: string | URL) => void;

beforeEach(() => {
  localStorage.clear();
  vi.mocked(logout).mockResolvedValue(undefined);
  vi.stubGlobal(
    "confirm",
    vi.fn(() => true),
  );
  reload = vi.fn();
  vi.spyOn(location, "replace").mockImplementation(reload);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Settings", () => {
  it("sets the theme of this device", () => {
    open();
    expect(
      screen.getByRole("radio", { name: "Like the device" }),
    ).toHaveProperty("checked", true);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(readPrefs().theme).toBe("dark");
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveProperty(
      "checked",
      true,
    );
  });

  it("sets the text size songs open with, within its limits", () => {
    updatePrefs((prefs) => ({ ...prefs, textSize: 34 }));
    open();
    fireEvent.click(button("A+ bigger text"));
    expect(readPrefs().textSize).toBe(36);
    expect(button("A+ bigger text")).toHaveProperty("disabled", true);
    fireEvent.click(button("A− smaller text"));
    expect(readPrefs().textSize).toBe(34);
  });

  it.each([
    ["synced", "Every song was downloaded again."],
    ["offline", "Offline: nothing was downloaded."],
  ] as const)(
    "downloads all songs again, and says how it went: %s",
    async (result, said) => {
      let end: (result: SyncResult) => void = () => {};
      const { onDownload } = open({
        onDownload: vi.fn(
          () => new Promise<SyncResult>((resolve) => (end = resolve)),
        ),
      });
      fireEvent.click(button("Download all songs again"));
      expect(onDownload).toHaveBeenCalledOnce();
      expect(downloaded()).toBe("Downloading…");
      expect(button("Download all songs again")).toHaveProperty(
        "disabled",
        true,
      );
      end(result);
      await waitFor(() => expect(downloaded()).toBe(said));
      expect(button("Download all songs again")).toHaveProperty(
        "disabled",
        false,
      );
    },
  );

  it("logs out after asking, forgetting the songs and settings of this device", async () => {
    updatePrefs((prefs) => ({ ...prefs, theme: "dark" }));
    const { songs } = open({ outbox: 2 });
    fireEvent.click(button("Log out"));
    await waitFor(() => expect(reload).toHaveBeenCalledWith("/"));
    expect(confirm).toHaveBeenCalledWith(
      "Log out and remove the songs from this device? 2 changes not sent to GitHub yet will be lost.",
    );
    expect(logout).toHaveBeenCalledOnce();
    expect(songs.clear).toHaveBeenCalledOnce();
    expect(localStorage.length).toBe(0);
  });

  it("stays as it is when the answer is no", async () => {
    vi.mocked(confirm).mockReturnValue(false);
    const { songs } = open();
    fireEvent.click(button("Log out"));
    await waitFor(() =>
      expect(confirm).toHaveBeenCalledWith(
        "Log out and remove the songs from this device?",
      ),
    );
    expect(logout).not.toHaveBeenCalled();
    expect(songs.clear).not.toHaveBeenCalled();
  });

  it("keeps everything when the server cannot log out", async () => {
    vi.mocked(logout).mockRejectedValue(
      new ApiError(0, "No connection to the server."),
    );
    const { songs } = open();
    fireEvent.click(button("Log out"));
    expect(
      await screen.findByText("Not logged out: No connection to the server."),
    ).toBeTruthy();
    expect(songs.clear).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
