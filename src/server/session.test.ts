import { afterEach, describe, expect, it, vi } from "vitest";
import { serverEnv, withServerEnv } from "../../tests/server-env";
import {
  checkWrite,
  endSessionCookie,
  newSessionCookie,
  requireSession,
} from "./session";

withServerEnv();
afterEach(() => {
  vi.useRealTimers();
});

const DAY = 24 * 60 * 60 * 1000;
const site = "https://accords.test";
const call = (headers: Record<string, string> = {}) =>
  new Request(`${site}/api/songs`, { headers });
const loggedIn = async () =>
  call({ cookie: (await newSessionCookie(call())).split(";")[0]! });

describe("session cookie", () => {
  it("lets a request with a new session through", async () => {
    expect(await requireSession(await loggedIn())).toBeNull();
  });

  it("keeps the device logged in for 180 days, out of reach of scripts", async () => {
    const cookie = await newSessionCookie(call());
    expect(cookie).toMatch(/^session=[^;]+; Path=\/; Max-Age=15552000;/);
    expect(cookie).toContain("; HttpOnly; SameSite=Lax; Secure");
    const local = new Request("http://localhost:3000/api/login");
    expect(await newSessionCookie(local)).not.toContain("Secure");
  });

  it("answers 401 without a valid session", async () => {
    const answer = await requireSession(call());
    expect(answer?.status).toBe(401);
    expect(await answer?.json()).toMatchObject({ error: "not_logged_in" });

    const good = (await loggedIn()).headers.get("cookie")!;
    const [expires, signature] = good.slice("session=".length).split(".");
    const flip = (text: string) =>
      (text[0] === "A" ? "B" : "A") + text.slice(1);
    for (const value of [
      `${Number(expires) + 1}.${signature}`,
      `${expires}.${flip(signature!)}`,
      `${expires}.${signature}!!`,
      `x${expires}.${signature}`,
      `${expires}.${signature}.${signature}`,
      "nonsense",
      "",
    ]) {
      expect(
        (await requireSession(call({ cookie: `session=${value}` })))?.status,
      ).toBe(401);
    }
  });

  it("ends after 180 days", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const request = await loggedIn();
    vi.setSystemTime(Date.now() + 179 * DAY);
    expect(await requireSession(request)).toBeNull();
    vi.setSystemTime(Date.now() + 2 * DAY);
    expect((await requireSession(request))?.status).toBe(401);
  });

  it("logs every device out when the secret or the password changes", async () => {
    const request = await loggedIn();
    vi.stubEnv("APP_PASSWORD", "another-password");
    expect((await requireSession(request))?.status).toBe(401);
    vi.stubEnv("APP_PASSWORD", serverEnv.APP_PASSWORD);
    expect(await requireSession(request)).toBeNull();
    vi.stubEnv("SESSION_SECRET", "another-secret-another-secret-another");
    expect((await requireSession(request))?.status).toBe(401);
  });

  it("clears the cookie on logout", () => {
    expect(endSessionCookie(call())).toBe(
      "session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
    );
  });
});

describe("writes", () => {
  const write = (headers: Record<string, string>) =>
    new Request(`${site}/api/songs/file`, { method: "PUT", headers });
  const json = { "content-type": "application/json" };

  it("accepts JSON from the app's own address", () => {
    expect(checkWrite(write({ ...json, origin: site }))).toBeNull();
    const charset = { "content-type": "application/json; charset=utf-8" };
    expect(checkWrite(write({ ...charset, origin: site }))).toBeNull();
  });

  it("refuses another address and other content", async () => {
    const foreign = { ...json, origin: "https://evil.test" };
    for (const headers of [json, foreign]) {
      const answer = checkWrite(write(headers));
      expect(answer?.status).toBe(403);
      expect(await answer?.json()).toMatchObject({ error: "forbidden" });
    }
    const form = { "content-type": "text/plain", origin: site };
    expect(checkWrite(write(form))?.status).toBe(415);
    expect(checkWrite(write({ origin: site }))?.status).toBe(415);
  });
});
