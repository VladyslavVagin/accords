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
});
