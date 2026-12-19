import { describe, expect, it, vi } from "vitest";
import { answer } from "./errors";
import { GitHubError } from "./github-client";

describe("answer", () => {
  it("turns GitHub trouble into 502 and leaves other errors alone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = await answer("GET /x", () =>
      Promise.reject(new GitHubError(503)),
    );
    expect(down.status).toBe(502);
    const bug = answer("GET /x", () => Promise.reject(new TypeError("bug")));
    await expect(bug).rejects.toThrow("bug");
  });

  // An expired token (401), one without the songs repository (404) or without its contents (403).
  it("tells a refused token or repository from GitHub being down", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const status of [401, 403, 404]) {
      const refused = await answer("GET /x", () =>
        Promise.reject(new GitHubError(status)),
      );
      expect(refused.status).toBe(500);
      expect(await refused.json()).toMatchObject({ error: "github_refused" });
    }
    expect(JSON.parse(log.mock.calls[0]![0] as string)).toEqual({
      code: "github_refused",
      status: 500,
      route: "GET /x",
      github: 401,
    });
  });
});
