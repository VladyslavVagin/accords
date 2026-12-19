import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as list } from "@/app/api/songs/route";
import { POST as batch } from "@/app/api/songs/batch/route";
import { DELETE as remove, PUT as save } from "@/app/api/songs/file/route";
import { REPO_API, withFakeGitHub } from "../../tests/github-mock";
import { serverEnv, withServerEnv } from "../../tests/server-env";
import { newSessionCookie } from "./session";

withServerEnv();
const { server, state } = withFakeGitHub({
  "Ранок.txt": "Am\nРанок\n",
  "old/Old.txt": new Uint8Array([0xd0, 0xe0, 0xed, 0xee, 0xea]),
  "README.md": "not a song",
});

const site = "https://accords.test";
let cookie = "";
beforeEach(async () => {
  cookie = (await newSessionCookie(new Request(site))).split(";")[0]!;
});

const call = (method: string, body?: object, headers = {}) =>
  new Request(`${site}/api/songs`, {
    method,
    headers: {
      cookie,
      origin: site,
      "content-type": "application/json",
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
const json = async (answer: Response) => [answer.status, await answer.json()];
const songs = async () =>
  (await (await list(call("GET"))).json()).songs as {
    path: string;
    sha: string;
  }[];
const shaOf = async (path: string) =>
  (await songs()).find((song) => song.path === path)!.sha;
const onGitHub = async (path: string) => {
  const answer = await state.github.handle(
    new Request(`${REPO_API}/contents/${encodeURIComponent(path)}`, {
      headers: { authorization: "Bearer x" },
    }),
  );
  if (answer.status === 404) return null;
  const { content } = (await answer.json()) as { content: string };
  return Buffer.from(content, "base64").toString();
};

describe("reading songs", () => {
  it("lists the songs on the branch, without other files", async () => {
    expect(await songs()).toEqual([
      { path: "old/Old.txt", sha: expect.stringMatching(/^[0-9a-f]{40}$/) },
      { path: "Ранок.txt", sha: expect.any(String) },
    ]);
  });

  it("leaves out songs whose names it could not save", async () => {
    state.github.pc.edit("What?.txt", "Am");
    state.github.pc.edit("CON.txt", "Am");
    expect((await songs()).map((song) => song.path)).toEqual([
      "old/Old.txt",
      "Ранок.txt",
    ]);
  });

  it("works inside the songs folder only", async () => {
    vi.stubEnv("SONGS_FOLDER", "old");
    expect(await songs()).toEqual([
      { path: "Old.txt", sha: expect.any(String) },
    ]);
    const sha = await shaOf("Old.txt");
    const answer = await save(
      call("PUT", { path: "Old.txt", text: "new", baseSha: sha }),
    );
    expect(answer.status).toBe(200);
    expect(await onGitHub("old/Old.txt")).toBe("new");
  });

  it("reads songs by sha, whatever their encoding", async () => {
    const shas = [await shaOf("old/Old.txt"), await shaOf("Ранок.txt")];
    expect(await json(await batch(call("POST", { shas })))).toEqual([
      200,
      {
        songs: [
          { sha: shas[0], text: "Ранок" },
          { sha: shas[1], text: "Am\nРанок\n" },
        ],
      },
    ]);
  });

  it("reads at most 100 songs at a time", async () => {
    const sha = await shaOf("Ранок.txt");
    for (const shas of [[], Array(101).fill(sha), ["not-a-sha"]]) {
      expect((await batch(call("POST", { shas }))).status).toBe(400);
    }
  });
});

describe("saving songs", () => {
  it("saves an edit and creates a new song", async () => {
    const baseSha = await shaOf("Ранок.txt");
    const [status, body] = await json(
      await save(
        call("PUT", { path: "Ранок.txt", text: "C\nРанок\n", baseSha }),
      ),
    );
    expect(status).toBe(200);
    expect(body).toEqual({ sha: await shaOf("Ранок.txt") });
    expect(await onGitHub("Ранок.txt")).toBe("C\nРанок\n");

    const created = { path: "new/Нова.txt", text: "Am", baseSha: null };
    expect((await save(call("PUT", created))).status).toBe(200);
    expect(await onGitHub("new/Нова.txt")).toBe("Am");
  });

  it("answers a conflict with GitHub's version", async () => {
    const baseSha = await shaOf("Ранок.txt");
    await save(call("PUT", { path: "Ранок.txt", text: "theirs", baseSha }));
    const [status, body] = await json(
      await save(call("PUT", { path: "Ранок.txt", text: "mine", baseSha })),
    );
    expect(status).toBe(409);
    expect(body).toMatchObject({
      error: "conflict",
      remote: { sha: await shaOf("Ранок.txt"), text: "theirs" },
    });
    expect(await onGitHub("Ранок.txt")).toBe("theirs");
  });

  it("tries once more when another file was committed at the same moment", async () => {
    server.use(
      http.put(
        `${REPO_API}/contents/*`,
        () => HttpResponse.json({}, { status: 409 }),
        {
          once: true,
        },
      ),
    );
    const baseSha = await shaOf("Ранок.txt");
    const answer = await save(
      call("PUT", { path: "Ранок.txt", text: "mine", baseSha }),
    );
    expect(answer.status).toBe(200);
    expect(await onGitHub("Ранок.txt")).toBe("mine");
  });

  it("treats creating an existing song as a conflict, unless GitHub has our text", async () => {
    const mine = { path: "Ранок.txt", text: "mine", baseSha: null };
    const [status, body] = await json(await save(call("PUT", mine)));
    expect(status).toBe(409);
    expect(body).toMatchObject({ remote: { text: "Am\nРанок\n" } });

    const same = { ...mine, text: "Am\nРанок\n" };
    expect(await json(await save(call("PUT", same)))).toEqual([
      200,
      { sha: await shaOf("Ранок.txt") },
    ]);
  });

  it("succeeds when GitHub saved a write whose answer got lost", async () => {
    server.use(
      http.put(
        `${REPO_API}/contents/*`,
        async ({ request }) => {
          await state.github.handle(request);
          return HttpResponse.json({ message: "lost" }, { status: 502 });
        },
        { once: true },
      ),
    );
    const baseSha = await shaOf("Ранок.txt");
    const [status, body] = await json(
      await save(call("PUT", { path: "Ранок.txt", text: "mine", baseSha })),
    );
    expect(status).toBe(200);
    expect(body).toEqual({ sha: await shaOf("Ранок.txt") });
  });

  it("sends writes to GitHub one at a time", async () => {
    let active = 0;
    let most = 0;
    server.use(
      http.put(`${REPO_API}/contents/*`, async ({ request }) => {
        most = Math.max(most, ++active);
        await new Promise((resolve) => setTimeout(resolve, 20));
        active--;
        return state.github.handle(request);
      }),
    );
    const answers = await Promise.all(
      ["A.txt", "B.txt", "C.txt"].map((path) =>
        save(call("PUT", { path, text: path, baseSha: null })),
      ),
    );
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
    expect(most).toBe(1);
  });
});

describe("songs gone from GitHub", () => {
  it("answers a conflict with nothing when the song was deleted on GitHub", async () => {
    const baseSha = await shaOf("Ранок.txt");
    await remove(call("DELETE", { path: "Ранок.txt", baseSha }));
    const [status, body] = await json(
      await save(call("PUT", { path: "Ранок.txt", text: "mine", baseSha })),
    );
    expect(status).toBe(409);
    expect(body).toMatchObject({ error: "conflict", remote: null });
  });

  it("answers 500, not 'deleted', when the branch or repository is missing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const baseSha = await shaOf("Ранок.txt");
    server.use(
      http.all(`${REPO_API}/*`, () =>
        HttpResponse.json({ message: "Not Found" }, { status: 404 }),
      ),
    );
    const song = { path: "Ранок.txt", baseSha };
    expect((await remove(call("DELETE", song))).status).toBe(500);
    expect((await save(call("PUT", { ...song, text: "mine" }))).status).toBe(
      500,
    );
  });

  it("tries only once more, then blames GitHub while the song is unchanged there", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let puts = 0;
    server.use(
      http.put(`${REPO_API}/contents/*`, () => {
        puts++;
        return HttpResponse.json({}, { status: 409 });
      }),
    );
    const baseSha = await shaOf("Ранок.txt");
    const answer = await save(
      call("PUT", { path: "Ранок.txt", text: "mine", baseSha }),
    );
    expect(answer.status).toBe(502);
    expect(puts).toBe(2);
  });

  it("blames GitHub at once for another refusal while the song is unchanged there", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let puts = 0;
    server.use(
      http.put(`${REPO_API}/contents/*`, () => {
        puts++;
        return HttpResponse.json({}, { status: 422 });
      }),
    );
    const created = { path: "Нова.txt", text: "Am", baseSha: null };
    expect((await save(call("PUT", created))).status).toBe(502);
    const baseSha = await shaOf("Ранок.txt");
    const edited = { path: "Ранок.txt", text: "mine", baseSha };
    expect((await save(call("PUT", edited))).status).toBe(502);
    expect(puts).toBe(2);
  });
});

describe("deleting songs", () => {
  it("deletes a song, also one that is already gone", async () => {
    const baseSha = await shaOf("Ранок.txt");
    for (let i = 0; i < 2; i++) {
      const answer = await remove(
        call("DELETE", { path: "Ранок.txt", baseSha }),
      );
      expect(answer.status).toBe(204);
    }
    expect(await onGitHub("Ранок.txt")).toBeNull();
  });

  it("does not delete a song that changed on GitHub", async () => {
    const baseSha = await shaOf("Ранок.txt");
    await save(call("PUT", { path: "Ранок.txt", text: "theirs", baseSha }));
    const [status, body] = await json(
      await remove(call("DELETE", { path: "Ранок.txt", baseSha })),
    );
    expect(status).toBe(409);
    expect(body).toMatchObject({ remote: { text: "theirs" } });
  });
});

describe("refusals", () => {
  it("answers 401 without a session", async () => {
    cookie = "";
    const sha = "0".repeat(40);
    const answers = [
      await list(call("GET")),
      await batch(call("POST", { shas: [sha] })),
      await save(call("PUT", { path: "a.txt", text: "", baseSha: null })),
      await remove(call("DELETE", { path: "a.txt", baseSha: sha })),
    ];
    expect(answers.map((answer) => answer.status)).toEqual([
      401, 401, 401, 401,
    ]);
    expect(state.calls).toEqual([]);
  });

  it("refuses unsafe paths, texts over 256 KB and writes from elsewhere", async () => {
    const put = (body: object, headers = {}) =>
      save(call("PUT", body, headers));
    const song = { path: "a.txt", text: "Am", baseSha: null };
    for (const path of ["../a.txt", "con.txt", "a?.txt", "a", "/a.txt"]) {
      expect((await put({ ...song, path })).status).toBe(400);
    }
    const big = "й".repeat(128 * 1024 + 1);
    expect(await json(await put({ ...song, text: big }))).toEqual([
      400,
      expect.objectContaining({ error: "invalid_request" }),
    ]);
    expect((await put({ ...song, text: "й".repeat(128 * 1024) })).status).toBe(
      200,
    );
    expect((await put(song, { origin: "https://evil.test" })).status).toBe(403);
    const unsafe = { path: "con.txt", baseSha: "0".repeat(40) };
    expect((await remove(call("DELETE", unsafe))).status).toBe(400);
  });

  it("answers 500 when GitHub refuses, 502 when it is down, and logs no secrets", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const answers = [
      [401, 500, "github_refused"],
      [404, 500, "github_refused"],
      [503, 502, "github_unavailable"],
    ] as const;
    for (const [github, status, code] of answers) {
      server.use(
        http.get(`${REPO_API}/git/trees/*`, () =>
          HttpResponse.json({ message: "x" }, { status: github }),
        ),
      );
      expect(await json(await list(call("GET")))).toEqual([
        status,
        expect.objectContaining({ error: code }),
      ]);
      expect(JSON.parse(log.mock.lastCall![0] as string)).toEqual({
        code,
        status,
        route: "GET /api/songs",
        github,
      });
    }
    const logged = log.mock.calls.flat().join("\n");
    for (const secret of Object.values(serverEnv)) {
      expect(logged).not.toContain(secret);
    }
  });

  it("goes on with the next write after one failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.put(
        `${REPO_API}/contents/*`,
        () => HttpResponse.json({}, { status: 401 }),
        { once: true },
      ),
    );
    const song = { path: "a.txt", text: "Am", baseSha: null };
    expect((await save(call("PUT", song))).status).toBe(500);
    expect((await save(call("PUT", song))).status).toBe(200);
  });

  it("fails with the name of a missing setting", async () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    await expect(list(call("GET"))).rejects.toThrow("GITHUB_TOKEN");
  });
});
