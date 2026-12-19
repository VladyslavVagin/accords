import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP, withFakeApi } from "../../tests/api-mock";
import { type Db, openDb } from "./db";
import { repository } from "./repository";
import { forgetAll, sync, syncWhenNeeded } from "./sync-engine";

const { server, state, api, forward } = withFakeApi({
  "Ранок.txt": "Am\nРанок\n",
  "Вечір.txt": "Dm\nВечір\n",
  "README.md": "songs",
});

let db: Db;
const songs = () => repository(db);

// An editor that has the song as it is stored now.
const edit = async (path: string, text: string) =>
  songs().save(path, text, (await db.get("songs", path))!);
// A screen that shows the song as it is stored now deletes it.
const remove = async (path: string) =>
  songs().remove(path, (await db.get("songs", path))!);
const run = () => sync(songs());
const pc = () => state.github.pc;
const phone = async () =>
  Object.fromEntries(
    (await songs().all()).map((song) => [
      song.path,
      `${song.state}: ${song.text}`,
    ]),
  );

beforeEach(async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("location", new URL(APP));
  db = await openDb();
});

afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

describe("first start", () => {
  it("downloads every song, 100 in a request", async () => {
    for (let i = 0; i < 99; i++) pc().edit(`${i}.txt`, `Song ${i}`);
    expect(await run()).toBe("synced");
    expect(await songs().list()).toHaveLength(101);
    expect(api.calls).toEqual([
      "GET /api/songs",
      "POST /api/songs/batch",
      "POST /api/songs/batch",
    ]);
  });

  it("keeps the songs and asks only for the list next time", async () => {
    await run();
    expect(await phone()).toEqual({
      "Вечір.txt": "synced: Dm\nВечір\n",
      "Ранок.txt": "synced: Am\nРанок\n",
    });
    api.calls = [];
    expect(await run()).toBe("synced");
    expect(api.calls).toEqual(["GET /api/songs"]);
  });
});

describe("changes on the PC", () => {
  it("pulls an edited song and forgets a deleted one", async () => {
    await run();
    pc().edit("Ранок.txt", "C\nРанок\n");
    pc().remove("Вечір.txt");
    await run();
    expect(await phone()).toEqual({ "Ранок.txt": "synced: C\nРанок\n" });
  });

  it("downloads every song again when asked, keeping a change not sent", async () => {
    await run();
    const kept = (await db.get("songs", "Вечір.txt"))!;
    await db.put("songs", { ...kept, text: "lost" });
    await edit("Ранок.txt", "C\nРанок\n");
    server.use(
      http.put(`${APP}/api/songs/file`, () =>
        HttpResponse.text("Too large", { status: 413 }),
      ),
    );
    expect(await sync(songs(), { again: true })).toBe("synced");
    expect(await phone()).toEqual({
      "Вечір.txt": "synced: Dm\nВечір\n",
      "Ранок.txt": "modified: C\nРанок\n",
    });
  });

  it("keeps a song deleted on GitHub but edited on the phone, as a conflict", async () => {
    await run();
    await edit("Вечір.txt", "mine");
    pc().remove("Вечір.txt");
    await run();
    expect(await songs().get("Вечір.txt")).toMatchObject({
      state: "conflict",
      remote: null,
      text: "mine",
    });
  });
});

describe("changes on the phone", () => {
  it("uploads an edit, a new song and a delete", async () => {
    await run();
    await edit("Ранок.txt", "mine");
    await songs().create("Нова.txt", "new");
    await remove("Вечір.txt");
    expect(await run()).toBe("synced");
    expect(["Ранок.txt", "Нова.txt", "Вечір.txt"].map(pc().read)).toEqual([
      "mine",
      "new",
      undefined,
    ]);
    expect(await phone()).toEqual({
      "Нова.txt": "synced: new",
      "Ранок.txt": "synced: mine",
    });
    api.calls = [];
    await run();
    expect(api.calls).toEqual(["GET /api/songs"]);
  });

  it("keeps an edit made offline and uploads it once back online", async () => {
    await run();
    server.use(http.all(`${APP}/api/*`, () => HttpResponse.error()));
    await edit("Ранок.txt", "offline");
    expect(await run()).toBe("offline");
    expect(await songs().outbox()).toHaveLength(1);
    server.resetHandlers();
    expect(await run()).toBe("synced");
    expect(pc().read("Ранок.txt")).toBe("offline");
  });

  it("keeps everything when the login expired, and goes on after login", async () => {
    await run();
    await edit("Ранок.txt", "mine");
    api.loggedIn = false;
    expect(await run()).toBe("login");
    expect(await phone()).toEqual({
      "Вечір.txt": "synced: Dm\nВечір\n",
      "Ранок.txt": "modified: mine",
    });
    api.loggedIn = true;
    expect(await run()).toBe("synced");
    expect(pc().read("Ранок.txt")).toBe("mine");
  });

  it("keeps the edits while GitHub is down or the answer cannot be read", async () => {
    await run();
    await edit("Ранок.txt", "mine");
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.all("https://api.github.com/*", () =>
        HttpResponse.json({}, { status: 503 }),
      ),
    );
    expect(await run()).toBe("unavailable");
    server.resetHandlers();
    server.use(http.get(`${APP}/api/songs`, () => new HttpResponse("<html>")));
    expect(await run()).toBe("unavailable");
    server.resetHandlers();
    server.use(
      http.get(`${APP}/api/songs`, () => HttpResponse.json({ songs: "x" })),
    );
    expect(await run()).toBe("unavailable");
    expect(await phone()).toMatchObject({ "Ранок.txt": "synced: mine" });
  });

  it("tells GitHub refusing the app's settings from GitHub being down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.all("https://api.github.com/*", () =>
        HttpResponse.json({ message: "Bad credentials" }, { status: 401 }),
      ),
    );
    expect(await run()).toBe("settings");
    // A bare 500: a bug, or Vercel itself.
    server.use(
      http.get(
        `${APP}/api/songs`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    expect(await run()).toBe("unavailable");
  });

  it("gives up on a request after 30 seconds", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort());
    expect(await run()).toBe("offline");
    expect(timeout).toHaveBeenCalledWith(30_000);
  });

  it("skips a song the server refuses and uploads the rest", async () => {
    await run();
    await songs().create("con.txt", "bad name");
    await songs().create("Велика.txt", "too large");
    await songs().create("Нова.txt", "new");
    server.use(
      http.put(`${APP}/api/songs/file`, async ({ request }) =>
        ((await request.clone().json()) as { path: string }).path ===
        "Велика.txt"
          ? new HttpResponse("Request Entity Too Large", { status: 413 })
          : forward(request),
      ),
    );
    expect(await run()).toBe("synced");
    expect(pc().read("Нова.txt")).toBe("new");
    expect((await songs().outbox()).map((song) => song.path)).toEqual([
      "con.txt",
      "Велика.txt",
    ]);
  });
});

describe("logging out", () => {
  // Logged out while the request runs: the sync's next request is refused.
  function logOutDuring(method: "put" | "post", path: string) {
    let forgotten: Promise<void> | undefined;
    server.use(
      http[method](`${APP}${path}`, async ({ request }) => {
        const answer = await forward(request);
        api.loggedIn = false;
        forgotten ??= forgetAll(songs());
        return answer;
      }),
    );
    return () => forgotten;
  }

  it("forgets the songs once an upload running ends, and deletes nothing on GitHub", async () => {
    await run();
    await edit("Ранок.txt", "mine");
    const forgotten = logOutDuring("put", "/api/songs/file");
    expect(await run()).toBe("login");
    await forgotten();
    expect(await songs().all()).toEqual([]);
    api.loggedIn = true;
    await run();
    expect(pc().read("Ранок.txt")).toBe("mine");
  });

  it("forgets the songs once a download running ends, putting none back", async () => {
    const forgotten = logOutDuring("post", "/api/songs/batch");
    await run();
    await forgotten();
    expect(await songs().all()).toEqual([]);
  });
});

describe("conflicts", () => {
  const conflict = async () => {
    await run();
    pc().edit("Ранок.txt", "PC");
    await edit("Ранок.txt", "phone");
    await run();
  };

  it("shows both versions when the song changed on the PC too", async () => {
    await conflict();
    expect(await songs().get("Ранок.txt")).toMatchObject({
      state: "conflict",
      text: "phone",
      remote: { text: "PC" },
    });
    expect(pc().read("Ранок.txt")).toBe("PC");
  });

  it("uploads mine after Keep mine", async () => {
    await conflict();
    await songs().keepMine("Ранок.txt");
    await run();
    expect(pc().read("Ранок.txt")).toBe("phone");
    expect(await phone()).toMatchObject({ "Ранок.txt": "synced: phone" });
  });

  it("takes GitHub's version after Use GitHub version", async () => {
    await conflict();
    await songs().useGitHub("Ранок.txt");
    api.calls = [];
    await run();
    expect(await phone()).toMatchObject({ "Ранок.txt": "synced: PC" });
    expect(api.calls).toEqual(["GET /api/songs"]);
  });

  it("brings back a song deleted on the phone but edited on the PC", async () => {
    await run();
    pc().edit("Ранок.txt", "PC");
    await remove("Ранок.txt");
    await run();
    expect(await phone()).toMatchObject({ "Ранок.txt": "synced: PC" });
    expect(pc().read("Ранок.txt")).toBe("PC");
  });
});

describe("changes while a sync runs", () => {
  it("ends in a conflict, not an overwrite, when a song is edited during its pull", async () => {
    await run();
    pc().edit("Ранок.txt", "PC");
    const opened = (await songs().get("Ранок.txt"))!;
    server.use(
      http.post(`${APP}/api/songs/batch`, async ({ request }) => {
        await songs().save("Ранок.txt", "phone", opened);
        return forward(request);
      }),
    );
    await run();
    expect(await phone()).toMatchObject({ "Ранок.txt": "modified: phone" });
    await run();
    expect(await songs().get("Ранок.txt")).toMatchObject({
      state: "conflict",
      text: "phone",
      remote: { text: "PC" },
    });
  });

  it("ends in a conflict when the editor saves over a version pulled meanwhile", async () => {
    await run();
    const opened = (await songs().get("Ранок.txt"))!;
    pc().edit("Ранок.txt", "PC");
    await run();
    await songs().save("Ранок.txt", "phone", opened);
    await run();
    expect(await songs().get("Ранок.txt")).toMatchObject({
      state: "conflict",
      remote: { text: "PC" },
    });
  });

  it("uploads a newer save made during an upload", async () => {
    await run();
    const saved = (await edit("Ранок.txt", "v1"))!;
    server.use(
      http.put(
        `${APP}/api/songs/file`,
        async ({ request }) => {
          await songs().save("Ранок.txt", "v2", saved);
          return forward(request);
        },
        { once: true },
      ),
    );
    expect(await run()).toBe("synced");
    expect(pc().read("Ранок.txt")).toBe("v2");
    expect(await phone()).toMatchObject({ "Ранок.txt": "synced: v2" });
  });

  it("uploads a new song made again during its first upload", async () => {
    await songs().create("Нова.txt", "v1");
    server.use(
      http.put(
        `${APP}/api/songs/file`,
        async ({ request }) => {
          await remove("Нова.txt");
          await songs().create("Нова.txt", "v2");
          return forward(request);
        },
        { once: true },
      ),
    );
    expect(await run()).toBe("synced");
    expect(pc().read("Нова.txt")).toBe("v2");
  });

  it("saves twice from the same editor without a false conflict", async () => {
    await run();
    const opened = (await songs().get("Ранок.txt"))!;
    const first = (await songs().save("Ранок.txt", "v1", opened))!;
    await run();
    await songs().save("Ранок.txt", "v2", first);
    expect(await run()).toBe("synced");
    expect(pc().read("Ранок.txt")).toBe("v2");
  });

  it("runs one sync at a time", async () => {
    await songs().create("Нова.txt", "new");
    expect(await Promise.all([run(), run()])).toEqual(["synced", "synced"]);
    expect(api.most).toBe(1);
    expect(pc().read("Нова.txt")).toBe("new");
  });
});

describe("when to sync", () => {
  it("syncs at start, back online and when the app is visible again", () => {
    const page = new EventTarget();
    const doc = Object.assign(new EventTarget(), {
      visibilityState: "visible",
    });
    vi.stubGlobal("window", page);
    vi.stubGlobal("document", doc);
    const start = vi.fn();
    const stop = syncWhenNeeded(start);
    page.dispatchEvent(new Event("online"));
    doc.dispatchEvent(new Event("visibilitychange"));
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(start).toHaveBeenCalledTimes(3);
    stop();
    page.dispatchEvent(new Event("online"));
    expect(start).toHaveBeenCalledTimes(3);
  });
});
