import "fake-indexeddb/auto";
import { forceCloseDatabase, IDBFactory } from "fake-indexeddb";
import { openDB, unwrap } from "idb";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import { type Db, type LocalSong, openDb } from "./db";
import { repository } from "./repository";

let db: Db;
const songs = () => repository(db);

// An editor that has the song as it is stored now.
const edit = async (path: string, text: string) =>
  songs().save(path, text, (await db.get("songs", path))!);
// A screen that shows the song as it is stored now deletes it.
const remove = async (path: string) =>
  songs().remove(path, (await db.get("songs", path))!);
const SHA = "a".repeat(40);

const synced = (path: string, text: string): LocalSong => ({
  path,
  baseSha: SHA,
  text,
  state: "synced",
  rev: 1,
  updatedAt: 0,
});

beforeEach(async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(1000);
  db = await openDb();
});

afterEach(() => {
  db.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the songs store", () => {
  it("keeps the songs when the app opens again", async () => {
    await songs().create("Ранок.txt", "Am");
    db.close();
    db = await openDb();
    expect(await songs().get("Ранок.txt")).toMatchObject({ text: "Am" });
  });

  it("forgets every song, also one not uploaded yet, for a device logged out", async () => {
    await songs().create("Ранок.txt", "Am");
    await songs().clear();
    expect(await songs().all()).toEqual([]);
  });

  it("lets a newer app version upgrade while this one is open", async () => {
    const newer = await openDB("accords", 2);
    expect(newer.version).toBe(2);
    newer.close();
  });

  it("tells the app when a newer version closed the store", async () => {
    db.close();
    const closed = vi.fn();
    db = await openDb({ closed });
    (await openDB("accords", 2)).close();
    expect(closed).toHaveBeenCalledOnce();
  });

  it("tells the app when the browser dropped the store", async () => {
    db.close();
    const lost = vi.fn();
    db = await openDb({ lost });
    // fake-indexeddb types it with the class where it means a connection.
    forceCloseDatabase(unwrap(db) as never);
    expect(lost).toHaveBeenCalledOnce();
  });
});

describe("new songs", () => {
  it("keeps a new song on the phone until it is uploaded", async () => {
    const song = {
      path: "Ранок.txt",
      baseSha: null,
      text: "Am",
      state: "new",
      rev: 1,
      updatedAt: 1000,
    };
    expect(await songs().create("Ранок.txt", "Am")).toEqual(song);
    expect(await songs().get("Ранок.txt")).toEqual(song);
    expect(await songs().list()).toEqual([song]);
    expect(await songs().outbox()).toEqual([song]);
  });

  it("refuses a second song with the same name", async () => {
    await songs().create("Ранок.txt", "Am");
    expect(await songs().create("Ранок.txt", "C")).toBeUndefined();
    await db.put("songs", synced("Вечір.txt", "Dm"));
    expect(await songs().create("Вечір.txt", "C")).toBeUndefined();
    const remote = { sha: "b".repeat(40), text: "G" };
    await db.put("songs", {
      ...synced("Ніч.txt", "E"),
      state: "conflict",
      remote,
    });
    expect(await songs().create("Ніч.txt", "C")).toBeUndefined();
    expect((await songs().list()).map((song) => song.text).sort()).toEqual([
      "Am",
      "Dm",
      "E",
    ]);
  });

  it("refuses a name that differs only in capitals, as a PC would keep one file for both", async () => {
    await db.put("songs", synced("Тестовий гурт - Ранок.txt", "Am"));
    expect(
      await songs().create("тестовий гурт - ранок.txt", "C"),
    ).toBeUndefined();
    // Its delete is uploaded first, as it waits longer.
    await db.put("songs", synced("Вечір.txt", "Dm"));
    await songs().remove("Вечір.txt", (await songs().get("Вечір.txt"))!);
    expect(await songs().create("ВЕЧІР.txt", "C")).toMatchObject({
      path: "ВЕЧІР.txt",
    });
  });

  it("lets only one of two songs made at the same moment win", async () => {
    const made = await Promise.all([
      songs().create("Ранок.txt", "Am"),
      songs().create("Ранок.txt", "C"),
    ]);
    expect(made).toEqual([expect.objectContaining({ text: "Am" }), undefined]);
    expect(await songs().get("Ранок.txt")).toMatchObject({
      text: "Am",
      rev: 1,
    });
  });

  it("answers only once a change is stored", async () => {
    const transaction = IDBDatabase.prototype.transaction;
    let stored = 0;
    vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementation(function (
      this: IDBDatabase,
      ...args: Parameters<typeof transaction>
    ) {
      const tx = transaction.apply(this, args);
      tx.addEventListener("complete", () => stored++);
      return tx;
    });
    const created = (await songs().create("Ранок.txt", "Am"))!;
    expect(stored).toBe(1);
    const saved = (await songs().save("Ранок.txt", "C", created))!;
    expect(stored).toBe(2);
    await songs().remove("Ранок.txt", saved);
    expect(stored).toBe(3);
  });

  it("reports a change the phone could not store", async () => {
    await songs().create("Ранок.txt", "Am");
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value: unknown,
    ) {
      return this.add(value);
    });
    await expect(edit("Ранок.txt", "C")).rejects.toThrow();
    vi.restoreAllMocks();
    expect(await songs().get("Ранок.txt")).toMatchObject({ text: "Am" });
  });
});

describe("saving", () => {
  it("marks an edit of an uploaded song as waiting for upload", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const saved = {
      ...synced("Ранок.txt", "C"),
      state: "modified",
      rev: 2,
      updatedAt: 1000,
    };
    expect(await edit("Ранок.txt", "C")).toEqual(saved);
    expect(await songs().get("Ранок.txt")).toEqual(saved);
  });

  it("keeps a song new until its first upload", async () => {
    await songs().create("Ранок.txt", "Am");
    await edit("Ранок.txt", "C");
    expect(await songs().get("Ранок.txt")).toMatchObject({
      state: "new",
      rev: 2,
      text: "C",
    });
  });

  it("keeps a conflict and GitHub's version while the song is edited", async () => {
    const remote = { sha: "b".repeat(40), text: "G" };
    await db.put("songs", {
      ...synced("Ранок.txt", "Am"),
      state: "conflict",
      remote,
    });
    await edit("Ранок.txt", "C");
    expect(await songs().get("Ранок.txt")).toMatchObject({
      state: "conflict",
      remote,
      text: "C",
    });
  });
});

describe("deleting", () => {
  it("forgets a song that was never uploaded", async () => {
    await songs().create("Ранок.txt", "Am");
    await remove("Ранок.txt");
    expect(await songs().get("Ранок.txt")).toBeUndefined();
    expect(await songs().outbox()).toEqual([]);
  });

  it("hides a deleted song until the delete is uploaded", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await remove("Ранок.txt");
    await remove("Ранок.txt");
    const deleted = {
      ...synced("Ранок.txt", "Am"),
      state: "deleted",
      rev: 2,
      updatedAt: 1000,
    };
    expect(await songs().list()).toEqual([]);
    expect(await songs().get("Ранок.txt")).toBeUndefined();
    expect(await songs().outbox()).toEqual([deleted]);
  });

  it("deletes only the song as the screen saw it", async () => {
    const seen = synced("Ранок.txt", "Am");
    await db.put("songs", seen);
    await edit("Ранок.txt", "C");
    expect(await songs().remove("Ранок.txt", seen)).toBe(false);
    await db.put("songs", { ...seen, state: "conflict", remote: null });
    expect(await songs().remove("Ранок.txt", seen)).toBe(false);
    expect(await songs().get("Ранок.txt")).toMatchObject({ state: "conflict" });
    const shown = (await songs().get("Ранок.txt"))!;
    expect(await songs().remove("Ранок.txt", shown)).toBe(true);
    expect(await songs().remove("Ранок.txt", shown)).toBe(true);
  });

  it("deletes a song only uploaded since the screen showed it", async () => {
    const shown = (await songs().create("Ранок.txt", "Am"))!;
    await songs().uploaded(shown, SHA);
    expect(await songs().remove("Ранок.txt", shown)).toBe(true);
    expect(await songs().outbox()).toMatchObject([{ state: "deleted" }]);
  });

  it("turns a song deleted and made again before upload into an edit", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await remove("Ранок.txt");
    expect(await songs().create("Ранок.txt", "C")).toMatchObject({
      baseSha: SHA,
      state: "modified",
      rev: 3,
      text: "C",
    });
  });
});

describe("the outbox", () => {
  it("lists changes waiting for upload, oldest first", async () => {
    await db.put("songs", synced("Синхр.txt", "Am"));
    await db.put("songs", synced("Видалена.txt", "Am"));
    await db.put("songs", {
      ...synced("Конфлікт.txt", "Am"),
      state: "conflict",
      remote: null,
    });
    vi.setSystemTime(3000);
    await songs().create("Нова.txt", "Am");
    vi.setSystemTime(2000);
    await remove("Видалена.txt");
    vi.setSystemTime(1000);
    await db.put("songs", synced("Змінена.txt", "Am"));
    await edit("Змінена.txt", "C");
    expect((await songs().outbox()).map((song) => song.path)).toEqual([
      "Змінена.txt",
      "Видалена.txt",
      "Нова.txt",
    ]);
  });
});

const B = "b".repeat(40);
const pc = { sha: B, text: "PC" };
const first = async () => (await songs().outbox())[0]!;

describe("saving from the editor", () => {
  it("builds on the song's own uploads while the editor's view is current", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const opened = (await songs().get("Ранок.txt"))!;
    const saved = (await songs().save("Ранок.txt", "C", opened))!;
    await songs().uploaded(saved, B);
    expect(await songs().save("Ранок.txt", "D", saved)).toMatchObject({
      baseSha: B,
      state: "modified",
      rev: 3,
    });
  });

  it("keeps the editor's base once a pull changed the song", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const opened = (await songs().get("Ранок.txt"))!;
    await songs().pulled(opened, "Ранок.txt", pc);
    expect(await songs().save("Ранок.txt", "C", opened)).toMatchObject({
      baseSha: SHA,
      state: "modified",
      text: "C",
    });
  });
});

describe("after an upload", () => {
  it("marks the song synced, or forgets it after its delete", async () => {
    const sent = (await songs().create("Ранок.txt", "Am"))!;
    await songs().uploaded(sent, B);
    expect(await songs().get("Ранок.txt")).toEqual({
      ...sent,
      baseSha: B,
      state: "synced",
    });
    await remove("Ранок.txt");
    await songs().uploaded(await first(), null);
    expect(await songs().all()).toEqual([]);
  });

  it("keeps a newer edit waiting, on top of the uploaded version", async () => {
    const sent = (await songs().create("Ранок.txt", "Am"))!;
    await edit("Ранок.txt", "C");
    await songs().uploaded(sent, B);
    expect(await songs().outbox()).toEqual([
      expect.objectContaining({ baseSha: B, state: "modified", text: "C" }),
    ]);
  });

  it("keeps a newer delete waiting, or forgets it when GitHub has no file", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const sent = (await edit("Ранок.txt", "C"))!;
    await remove("Ранок.txt");
    await songs().uploaded(sent, B);
    expect(await songs().outbox()).toEqual([
      expect.objectContaining({ baseSha: B, state: "deleted" }),
    ]);
    const deleted = await first();
    await songs().create("Ранок.txt", "D");
    await remove("Ранок.txt");
    await songs().uploaded(deleted, null);
    expect(await songs().all()).toEqual([]);
  });

  it("uploads the delete of a new song deleted during its first upload", async () => {
    const sent = (await songs().create("Ранок.txt", "Am"))!;
    await remove("Ранок.txt");
    await songs().uploaded(sent, B);
    expect(await songs().outbox()).toEqual([
      expect.objectContaining({ baseSha: B, state: "deleted" }),
    ]);
  });

  it("uploads a new song made again during its first upload", async () => {
    const sent = (await songs().create("Ранок.txt", "Am"))!;
    await remove("Ранок.txt");
    await songs().create("Ранок.txt", "C");
    await songs().uploaded(sent, B);
    expect(await songs().get("Ранок.txt")).toMatchObject({
      baseSha: B,
      state: "modified",
      text: "C",
      rev: 1,
    });
  });

  it("makes a song made again during its delete's upload new", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await remove("Ранок.txt");
    const sent = await first();
    await songs().create("Ранок.txt", "C");
    await songs().uploaded(sent, null);
    expect(await songs().get("Ранок.txt")).toMatchObject({
      baseSha: null,
      state: "new",
      text: "C",
    });
  });
});

describe("conflicts", () => {
  it("keeps the phone's text and GitHub's version side by side", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const sent = (await edit("Ранок.txt", "C"))!;
    await edit("Ранок.txt", "D");
    await songs().conflicted(sent, pc);
    expect(await songs().get("Ранок.txt")).toMatchObject({
      state: "conflict",
      remote: pc,
      text: "D",
    });
    expect(await songs().outbox()).toEqual([]);
  });

  it("brings a deleted song back when GitHub has a newer version", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await db.put("songs", synced("Вечір.txt", "Dm"));
    await remove("Ранок.txt");
    await songs().conflicted(await first(), pc);
    expect(await songs().get("Ранок.txt")).toEqual({
      path: "Ранок.txt",
      text: "PC",
      baseSha: B,
      state: "synced",
      rev: 3,
      updatedAt: 1000,
    });
    await remove("Вечір.txt");
    await songs().conflicted(await first(), null);
    expect(await songs().all()).toHaveLength(1);
  });

  it("leaves a new song deleted during its upload to the next pull", async () => {
    const sent = (await songs().create("Ранок.txt", "Am"))!;
    await remove("Ранок.txt");
    await songs().conflicted(sent, pc);
    expect(await songs().all()).toEqual([]);
  });

  it("uploads mine over GitHub's version, or as a new song", async () => {
    await db.put("songs", {
      ...synced("Ранок.txt", "Am"),
      state: "conflict",
      remote: pc,
    });
    await db.put("songs", {
      ...synced("Вечір.txt", "Dm"),
      state: "conflict",
      remote: null,
    });
    await songs().keepMine("Ранок.txt");
    await songs().keepMine("Вечір.txt");
    expect(await songs().outbox()).toEqual([
      {
        ...synced("Вечір.txt", "Dm"),
        baseSha: null,
        state: "new",
        rev: 2,
        updatedAt: 1000,
      },
      {
        ...synced("Ранок.txt", "Am"),
        baseSha: B,
        state: "modified",
        rev: 2,
        updatedAt: 1000,
      },
    ]);
  });

  it("takes GitHub's version, or forgets a song deleted there", async () => {
    await db.put("songs", {
      ...synced("Ранок.txt", "Am"),
      state: "conflict",
      remote: pc,
    });
    await db.put("songs", {
      ...synced("Вечір.txt", "Dm"),
      state: "conflict",
      remote: null,
    });
    await songs().useGitHub("Ранок.txt");
    await songs().useGitHub("Вечір.txt");
    expect(await songs().all()).toEqual([
      { ...synced("Ранок.txt", "PC"), baseSha: B, rev: 2, updatedAt: 1000 },
    ]);
  });

  it("leaves a song alone when it is not in conflict", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await songs().keepMine("Ранок.txt");
    await songs().useGitHub("Ранок.txt");
    expect(await songs().all()).toEqual([synced("Ранок.txt", "Am")]);
  });

  it("drops only the phone's version when a song in conflict is deleted", async () => {
    await db.put("songs", {
      ...synced("Ранок.txt", "Am"),
      state: "conflict",
      remote: pc,
    });
    await db.put("songs", {
      ...synced("Вечір.txt", "Dm"),
      state: "conflict",
      remote: null,
    });
    await remove("Ранок.txt");
    await remove("Вечір.txt");
    expect(await songs().all()).toEqual([
      { ...synced("Ранок.txt", "PC"), baseSha: B, rev: 2, updatedAt: 1000 },
    ]);
  });

  it("deletes again when the newer version on GitHub is the phone's own", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await edit("Ранок.txt", "mine");
    await remove("Ранок.txt");
    await songs().conflicted(await first(), { sha: B, text: "mine" });
    expect(await songs().outbox()).toEqual([
      expect.objectContaining({ baseSha: B, state: "deleted", rev: 4 }),
    ]);
  });
});

describe("saving a song that changed under the editor", () => {
  it("ends in a conflict when the song was forgotten and pulled again", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const opened = (await songs().get("Ранок.txt"))!;
    await songs().forget(opened);
    await songs().pulled(undefined, "Ранок.txt", pc);
    expect(await songs().save("Ранок.txt", "mine", opened)).toMatchObject({
      baseSha: SHA,
      state: "modified",
    });
  });

  it("saves a song forgotten meanwhile from the editor's copy", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const opened = (await songs().get("Ранок.txt"))!;
    await songs().forget(opened);
    expect(await songs().save("Ранок.txt", "mine", opened)).toEqual({
      ...opened,
      text: "mine",
      state: "modified",
      rev: 2,
      updatedAt: 1000,
    });
  });

  it("never saves over a change on this phone the editor has not seen", async () => {
    // Without the editor's copy nothing could be checked, so it is required.
    expectTypeOf(songs().save).parameter(2).toEqualTypeOf<LocalSong>();
    await db.put("songs", synced("Ранок.txt", "Am"));
    const opened = (await songs().get("Ранок.txt"))!;
    await edit("Ранок.txt", "other tab");
    expect(await songs().save("Ранок.txt", "mine", opened)).toBeUndefined();
    await remove("Ранок.txt");
    expect(await songs().save("Ранок.txt", "mine", opened)).toBeUndefined();
    expect(await songs().outbox()).toEqual([
      expect.objectContaining({ state: "deleted", text: "other tab" }),
    ]);
  });

  it("never saves over a delete waiting to be uploaded", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await remove("Ранок.txt");
    expect(await edit("Ранок.txt", "C")).toBeUndefined();
    expect(await songs().outbox()).toEqual([
      expect.objectContaining({ state: "deleted", text: "Am" }),
    ]);
  });
});

describe("pulling", () => {
  it("writes GitHub's version into a song unchanged on the phone", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await songs().pulled(await songs().get("Ранок.txt"), "Ранок.txt", pc);
    await songs().pulled(undefined, "Нова.txt", pc);
    expect(await songs().all()).toEqual([
      { ...synced("Нова.txt", "PC"), baseSha: B, updatedAt: 1000 },
      { ...synced("Ранок.txt", "PC"), baseSha: B, rev: 2, updatedAt: 1000 },
    ]);
  });

  it("never writes over a change made on the phone meanwhile", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    const seen = await songs().get("Ранок.txt");
    await edit("Ранок.txt", "C");
    await songs().pulled(seen, "Ранок.txt", pc);
    await songs().create("Нова.txt", "Mine");
    await songs().pulled(undefined, "Нова.txt", pc);
    expect((await songs().all()).map((song) => song.text)).toEqual([
      "Mine",
      "C",
    ]);
  });

  it("forgets a song deleted on GitHub unless it changed on the phone", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await db.put("songs", synced("Вечір.txt", "Dm"));
    const [evening, morning] = await songs().all();
    await edit("Вечір.txt", "C");
    await songs().forget(evening!);
    await songs().forget(morning!);
    expect(await songs().all()).toEqual([
      expect.objectContaining({ path: "Вечір.txt", state: "modified" }),
    ]);
  });
});

describe("resolving a conflict in the editor", () => {
  it("gives the editor the song to save on from", async () => {
    await db.put("songs", {
      ...synced("Ранок.txt", "Am"),
      state: "conflict",
      remote: pc,
    });
    const mine = await songs().keepMine("Ранок.txt");
    expect(mine).toEqual(await db.get("songs", "Ранок.txt"));
    expect(await songs().save("Ранок.txt", "C", mine!)).toMatchObject({
      baseSha: B,
      state: "modified",
      text: "C",
    });
    await db.put("songs", {
      ...synced("Вечір.txt", "Dm"),
      state: "conflict",
      remote: pc,
    });
    const theirs = await songs().useGitHub("Вечір.txt");
    expect(theirs).toEqual(await db.get("songs", "Вечір.txt"));
    expect(await songs().save("Вечір.txt", "D", theirs!)).toMatchObject({
      baseSha: B,
      state: "modified",
      text: "D",
    });
    await db.put("songs", {
      ...synced("Ніч.txt", "E"),
      state: "conflict",
      remote: null,
    });
    expect(await songs().useGitHub("Ніч.txt")).toBeUndefined();
    await db.put("songs", {
      ...synced("Ніч.txt", "E"),
      state: "conflict",
      remote: null,
    });
    expect(await songs().keepMine("Ніч.txt")).toEqual({
      ...synced("Ніч.txt", "E"),
      baseSha: null,
      state: "new",
      rev: 2,
      updatedAt: 1000,
    });
    expect(await songs().keepMine("Ніч.txt")).toBeUndefined();
    expect(await songs().useGitHub("Ніч.txt")).toBeUndefined();
  });
});
