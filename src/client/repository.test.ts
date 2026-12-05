import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Db, type LocalSong, openDb } from "./db";
import { repository } from "./repository";

let db: Db;
const songs = () => repository(db);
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

  it("lets a newer app version upgrade while this one is open", async () => {
    const newer = await openDB("accords", 2);
    expect(newer.version).toBe(2);
    newer.close();
  });
});

describe("new songs", () => {
  it("keeps a new song on the phone until it is uploaded", async () => {
    expect(await songs().create("Ранок.txt", "Am")).toBe(true);
    const song = {
      path: "Ранок.txt",
      baseSha: null,
      text: "Am",
      state: "new",
      rev: 1,
      updatedAt: 1000,
    };
    expect(await songs().get("Ранок.txt")).toEqual(song);
    expect(await songs().list()).toEqual([song]);
    expect(await songs().outbox()).toEqual([song]);
  });

  it("refuses a second song with the same name", async () => {
    await songs().create("Ранок.txt", "Am");
    expect(await songs().create("Ранок.txt", "C")).toBe(false);
    await db.put("songs", synced("Вечір.txt", "Dm"));
    expect(await songs().create("Вечір.txt", "C")).toBe(false);
    const remote = { sha: "b".repeat(40), text: "G" };
    await db.put("songs", {
      ...synced("Ніч.txt", "E"),
      state: "conflict",
      remote,
    });
    expect(await songs().create("Ніч.txt", "C")).toBe(false);
    expect((await songs().list()).map((song) => song.text).sort()).toEqual([
      "Am",
      "Dm",
      "E",
    ]);
  });

  it("lets only one of two songs made at the same moment win", async () => {
    const made = await Promise.all([
      songs().create("Ранок.txt", "Am"),
      songs().create("Ранок.txt", "C"),
    ]);
    expect(made).toEqual([true, false]);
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
    await songs().create("Ранок.txt", "Am");
    expect(stored).toBe(1);
    await songs().save("Ранок.txt", "C");
    expect(stored).toBe(2);
    await songs().remove("Ранок.txt");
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
    await expect(songs().save("Ранок.txt", "C")).rejects.toThrow();
    vi.restoreAllMocks();
    expect(await songs().get("Ранок.txt")).toMatchObject({ text: "Am" });
  });
});

describe("saving", () => {
  it("marks an edit of an uploaded song as waiting for upload", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    expect(await songs().save("Ранок.txt", "C")).toBe(true);
    expect(await songs().get("Ранок.txt")).toEqual({
      ...synced("Ранок.txt", "C"),
      state: "modified",
      rev: 2,
      updatedAt: 1000,
    });
  });

  it("keeps a song new until its first upload", async () => {
    await songs().create("Ранок.txt", "Am");
    await songs().save("Ранок.txt", "C");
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
    await songs().save("Ранок.txt", "C");
    expect(await songs().get("Ранок.txt")).toMatchObject({
      state: "conflict",
      remote,
      text: "C",
    });
  });

  it("does not save a song that is not there", async () => {
    expect(await songs().save("Нема.txt", "C")).toBe(false);
    await db.put("songs", synced("Ранок.txt", "Am"));
    await songs().remove("Ранок.txt");
    expect(await songs().save("Ранок.txt", "C")).toBe(false);
    expect(await songs().get("Нема.txt")).toBeUndefined();
  });
});

describe("deleting", () => {
  it("forgets a song that was never uploaded", async () => {
    await songs().create("Ранок.txt", "Am");
    await songs().remove("Ранок.txt");
    expect(await songs().get("Ранок.txt")).toBeUndefined();
    expect(await songs().outbox()).toEqual([]);
  });

  it("hides a deleted song until the delete is uploaded", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await songs().remove("Ранок.txt");
    await songs().remove("Ранок.txt");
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

  it("turns a song deleted and made again before upload into an edit", async () => {
    await db.put("songs", synced("Ранок.txt", "Am"));
    await songs().remove("Ранок.txt");
    expect(await songs().create("Ранок.txt", "C")).toBe(true);
    expect(await songs().get("Ранок.txt")).toMatchObject({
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
    await songs().remove("Видалена.txt");
    vi.setSystemTime(1000);
    await db.put("songs", synced("Змінена.txt", "Am"));
    await songs().save("Змінена.txt", "C");
    expect((await songs().outbox()).map((song) => song.path)).toEqual([
      "Змінена.txt",
      "Видалена.txt",
      "Нова.txt",
    ]);
  });
});
