import { describe, expect, it } from "vitest";
import { createFakeGitHub } from "./fake-github.ts";

const repo = "https://api.github.com/repos/owner/songs";

function setup(files: Record<string, string | Uint8Array> = {}) {
  const github = createFakeGitHub(files);
  const call = async (method: string, path: string, body?: object) => {
    const response = await github.handle(
      new Request(repo + path, {
        method,
        headers: { authorization: "Bearer test" },
        body: body && JSON.stringify(body),
      }),
    );
    return { status: response.status, json: await response.json() };
  };
  return { github, call };
}

const base64 = (text: string) => Buffer.from(text).toString("base64");

describe("fake GitHub", () => {
  it("lists files with git blob shas", async () => {
    const { call } = setup({ "a.txt": "hello\n" });

    const { status, json } = await call("GET", "/git/trees/main?recursive=1");

    expect(status).toBe(200);
    expect(json.truncated).toBe(false);
    expect(json.tree).toEqual([
      expect.objectContaining({
        path: "a.txt",
        type: "blob",
        sha: "ce013625030ba8dba906f756967f9e9ca394464a",
      }),
    ]);
  });

  it("lists folders as tree entries, and only the top level without recursive", async () => {
    const { call } = setup({ "b.txt": "x\n", "Rock/Live/a.txt": "y\n" });
    const list = async (query: string) => {
      const { json } = await call("GET", `/git/trees/main${query}`);
      return json.tree.map(
        (entry: { type: string; path: string }) =>
          `${entry.type} ${entry.path}`,
      );
    };

    expect(await list("?recursive=1")).toEqual([
      "tree Rock",
      "tree Rock/Live",
      "blob Rock/Live/a.txt",
      "blob b.txt",
    ]);
    expect(await list("")).toEqual(["tree Rock", "blob b.txt"]);
  });

  it("wraps base64 content in lines of 60 characters, like GitHub", async () => {
    const { call } = setup({ "long.txt": "Am ".repeat(40) });

    const { json } = await call("GET", "/contents/long.txt");

    expect(json.content.split("\n").map((line: string) => line.length)).toEqual(
      [60, 60, 40, 0],
    );
  });

  it("answers 400 for a broken request instead of crashing", async () => {
    const { github } = setup();
    const put = (path: string, body: string) =>
      github.handle(
        new Request(repo + path, {
          method: "PUT",
          headers: { authorization: "Bearer test" },
          body,
        }),
      );

    expect((await put("/contents/a.txt", "{")).status).toBe(400);
    expect((await put("/contents/%E0.txt", "{}")).status).toBe(400);
  });

  it("returns blob content as base64, keeping the original bytes", async () => {
    const cp1251 = Uint8Array.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]);
    const { call } = setup({ "old.txt": cp1251 });
    const { json: tree } = await call("GET", "/git/trees/main?recursive=1");

    const { json } = await call("GET", `/git/blobs/${tree.tree[0].sha}`);

    expect(json.encoding).toBe("base64");
    expect(Buffer.from(json.content, "base64")).toEqual(Buffer.from(cp1251));
  });

  it("reads a file with a Cyrillic name through the contents API", async () => {
    const { call } = setup({ "Океан Ельзи - Обійми.txt": "Am C\n" });

    const { status, json } = await call(
      "GET",
      `/contents/${encodeURIComponent("Океан Ельзи - Обійми.txt")}`,
    );

    expect(status).toBe(200);
    expect(json.path).toBe("Океан Ельзи - Обійми.txt");
    expect(Buffer.from(json.content, "base64").toString()).toBe("Am C\n");
  });

  it("answers 404 for a missing file", async () => {
    const { call } = setup();

    expect((await call("GET", "/contents/missing.txt")).status).toBe(404);
  });

  it("updates a file when the sha matches", async () => {
    const { call } = setup({ "a.txt": "old\n" });
    const { json: before } = await call("GET", "/contents/a.txt");

    const { status, json } = await call("PUT", "/contents/a.txt", {
      message: "edit",
      content: base64("new\n"),
      sha: before.sha,
    });

    expect(status).toBe(200);
    expect(json.content.sha).not.toBe(before.sha);
    const { json: after } = await call("GET", "/contents/a.txt");
    expect(Buffer.from(after.content, "base64").toString()).toBe("new\n");
  });

  it("refuses an update with a stale sha (409) and keeps the file", async () => {
    const { call } = setup({ "a.txt": "theirs\n" });

    const { status } = await call("PUT", "/contents/a.txt", {
      message: "edit",
      content: base64("mine\n"),
      sha: "0".repeat(40),
    });

    expect(status).toBe(409);
    const { json } = await call("GET", "/contents/a.txt");
    expect(Buffer.from(json.content, "base64").toString()).toBe("theirs\n");
  });

  it("makes a file deleted meanwhile again (201), even from an update naming its old sha", async () => {
    const { call } = setup({ "a.txt": "x\n" });
    const { json: a } = await call("GET", "/contents/a.txt");
    await call("DELETE", "/contents/a.txt", { message: "delete", sha: a.sha });

    const { status } = await call("PUT", "/contents/a.txt", {
      message: "edit",
      content: base64("mine\n"),
      sha: a.sha,
    });

    expect(status).toBe(201);
    const { json } = await call("GET", "/contents/a.txt");
    expect(Buffer.from(json.content, "base64").toString()).toBe("mine\n");
  });

  it("creates a new file (201) but refuses to create an existing one (422)", async () => {
    const { call } = setup({ "a.txt": "x\n" });
    const create = (path: string) =>
      call("PUT", `/contents/${path}`, {
        message: "new",
        content: base64("y\n"),
      });

    expect((await create("b.txt")).status).toBe(201);
    expect((await create("a.txt")).status).toBe(422);
  });

  it("deletes a file with the right sha, answers 404 when it is gone and 409 for a stale sha", async () => {
    const { call } = setup({ "a.txt": "x\n", "b.txt": "y\n" });
    const { json: a } = await call("GET", "/contents/a.txt");
    const remove = (path: string, sha: string) =>
      call("DELETE", `/contents/${path}`, { message: "delete", sha });

    expect((await remove("a.txt", a.sha)).status).toBe(200);
    expect((await remove("a.txt", a.sha)).status).toBe(404);
    expect((await remove("b.txt", "0".repeat(40))).status).toBe(409);
    const { json: tree } = await call("GET", "/git/trees/main?recursive=1");
    expect(tree.tree.map((entry: { path: string }) => entry.path)).toEqual([
      "b.txt",
    ]);
  });

  it("answers 401 without a token", async () => {
    const { github } = setup();

    const response = await github.handle(
      new Request(`${repo}/git/trees/main?recursive=1`),
    );

    expect(response.status).toBe(401);
  });
});
