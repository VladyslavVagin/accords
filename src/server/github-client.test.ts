import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { REPO_API, withFakeGitHub } from "../../tests/github-mock";
import { withServerEnv } from "../../tests/server-env";
import {
  deleteFile,
  GitHubError,
  listFiles,
  readBlob,
  readFile,
  writeFile,
} from "./github-client";

withServerEnv();
const RANOK_1251 = new Uint8Array([0xd0, 0xe0, 0xed, 0xee, 0xea]);
const { server, state } = withFakeGitHub({
  "Ранок.txt": "Am\nРанок\n",
  "old/Old.txt": RANOK_1251,
  "README.md": "songs",
});

const shaOf = async (path: string) =>
  (await listFiles()).find((file) => file.path === path)!.sha;

describe("GitHub calls", () => {
  it("lists every file on the branch with the token", async () => {
    expect((await listFiles()).map((file) => file.path)).toEqual([
      "README.md",
      "old/Old.txt",
      "Ранок.txt",
    ]);
    const [call] = state.calls;
    expect(call?.path).toBe("/git/trees/main?recursive=1");
    expect(call?.headers.get("authorization")).toBe("Bearer test-token");
    expect(call?.headers.get("x-github-api-version")).toBe("2022-11-28");
  });

  it("reads a file by sha or by path", async () => {
    expect(await readBlob(await shaOf("old/Old.txt"))).toBe("Ранок");
    expect(await readFile("Ранок.txt")).toEqual({
      sha: await shaOf("Ранок.txt"),
      text: "Am\nРанок\n",
    });
    expect(await readFile("Нема.txt")).toBeNull();
    expect(state.calls.slice(-2).map((call) => call.path)).toEqual([
      `/contents/${encodeURIComponent("Нема.txt")}?ref=main`,
      "/git/trees/main",
    ]);
  });

  it("saves, creates and deletes on the branch", async () => {
    const sha = await shaOf("Ранок.txt");
    const saved = await writeFile("Ранок.txt", "C\nРанок\n", sha);
    expect(saved).toEqual({ ok: true, sha: expect.any(String) });
    expect(await readFile("Ранок.txt")).toMatchObject({ text: "C\nРанок\n" });
    expect(await writeFile("new/Нова.txt", "Am", null)).toMatchObject({
      ok: true,
    });
    expect(
      await deleteFile("new/Нова.txt", await shaOf("new/Нова.txt")),
    ).toEqual({
      ok: true,
      sha: null,
    });
    const writes = state.calls.filter((call) => call.method !== "GET");
    expect(writes.map((call) => call.body?.branch)).toEqual([
      "main",
      "main",
      "main",
    ]);
    expect(writes[0]?.body).toMatchObject({
      sha,
      content: Buffer.from("C\nРанок\n").toString("base64"),
    });
  });

  it("tells a conflict, an existing file and a missing one apart", async () => {
    const old = await shaOf("Ранок.txt");
    await writeFile("Ранок.txt", "changed", old);
    expect(await writeFile("Ранок.txt", "mine", old)).toEqual({
      ok: false,
      status: 409,
    });
    expect(await writeFile("Ранок.txt", "mine", null)).toEqual({
      ok: false,
      status: 422,
    });
    expect(await deleteFile("Нема.txt", old)).toEqual({
      ok: false,
      status: 404,
    });
  });
});

describe("GitHub trouble", () => {
  const answers = (...statuses: number[]) => {
    for (const status of statuses) {
      server.use(
        http.get(
          `${REPO_API}/git/trees/*`,
          () =>
            status
              ? HttpResponse.json({ message: "x" }, { status })
              : HttpResponse.error(),
          { once: true },
        ),
      );
    }
  };
  const failure = async () => {
    try {
      await listFiles();
      return null;
    } catch (error) {
      return error;
    }
  };

  it("tries again twice when GitHub is down or busy", async () => {
    answers(502, 0);
    expect(await listFiles()).toHaveLength(3);

    answers(503, 503, 503);
    expect(await failure()).toEqual(new GitHubError(503));

    answers(0, 0, 0);
    expect(await failure()).toEqual(new GitHubError(0));
  });

  it("tries again on a rate limit", async () => {
    answers(429);
    expect(await listFiles()).toHaveLength(3);
    server.use(
      http.get(
        `${REPO_API}/git/trees/*`,
        () =>
          HttpResponse.json(
            { message: "rate limit" },
            { status: 403, headers: { "x-ratelimit-remaining": "0" } },
          ),
        { once: true },
      ),
    );
    expect(await listFiles()).toHaveLength(3);
  });

  // GitHub says 403 for a token without the songs' contents too. A secondary rate limit says
  // when to try again, and may not say that nothing is left.
  it("calls a rate limit that outlasts the tries busy, not refused", async () => {
    const limits: Record<string, string>[] = [
      { "x-ratelimit-remaining": "0" },
      { "retry-after": "60" },
    ];
    for (const headers of limits) {
      server.use(
        http.get(`${REPO_API}/git/trees/*`, () =>
          HttpResponse.json(
            { message: "rate limit" },
            { status: 403, headers },
          ),
        ),
      );
      expect(await failure()).toEqual(new GitHubError(429));
    }
  });

  it("gives up at once when the token or the branch is wrong", async () => {
    for (const status of [401, 404]) {
      let calls = 0;
      server.use(
        http.get(`${REPO_API}/git/trees/*`, () => {
          calls++;
          return HttpResponse.json({ message: "x" }, { status });
        }),
      );
      expect(await failure()).toEqual(new GitHubError(status));
      expect(calls).toBe(1);
    }
  });

  it("treats an answer that cannot be read as GitHub trouble", async () => {
    server.use(
      http.get(`${REPO_API}/git/trees/*`, () => new HttpResponse("<html>")),
    );
    expect(await failure()).toBeInstanceOf(GitHubError);
  });

  it("refuses a file list GitHub cut short", async () => {
    server.use(
      http.get(`${REPO_API}/git/trees/*`, () =>
        HttpResponse.json({ tree: [], truncated: true }),
      ),
    );
    expect(await failure()).toBeInstanceOf(GitHubError);
  });
});
