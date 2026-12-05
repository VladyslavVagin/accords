import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/login/route";
import { POST as logout } from "@/app/api/logout/route";
import { serverEnv, withServerEnv } from "../../tests/server-env";

withServerEnv();
afterEach(() => {
  vi.useRealTimers();
});

const site = "https://accords.test";
const post = (path: string, body: unknown, headers = {}) =>
  new Request(`${site}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: site,
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const logIn = (password: string) => login(post("/api/login", { password }));
const logOut = (cookie?: string) =>
  logout(post("/api/logout", {}, cookie ? { cookie } : {}));
const sessionOf = (answer: Response) =>
  answer.headers.get("set-cookie")!.split(";")[0]!;

describe("login", () => {
  it("logs in with the right password", async () => {
    const answer = await logIn(serverEnv.APP_PASSWORD);
    expect(answer.status).toBe(204);
    expect(answer.headers.get("set-cookie")).toMatch(/^session=.+HttpOnly/);
    expect((await logOut(sessionOf(answer))).status).toBe(204);
  });

  it("waits a second before saying the password is wrong", async () => {
    const started = Date.now();
    const answer = await logIn(`${serverEnv.APP_PASSWORD}x`);
    expect(Date.now() - started).toBeGreaterThanOrEqual(990);
    expect(answer.status).toBe(401);
    expect(answer.headers.get("set-cookie")).toBeNull();
    expect(await answer.json()).toMatchObject({ error: "wrong_password" });
  });

  it("refuses a request that is not JSON from the app itself", async () => {
    const password = { password: serverEnv.APP_PASSWORD };
    const foreign = post("/api/login", password, {
      origin: "https://evil.test",
    });
    expect((await login(foreign)).status).toBe(403);
    expect((await login(post("/api/login", "{oops"))).status).toBe(400);
    expect((await login(post("/api/login", { pass: "x" }))).status).toBe(400);
  });
});

describe("logout and the session check", () => {
  it("clears the cookie", async () => {
    const answer = await logOut(sessionOf(await logIn(serverEnv.APP_PASSWORD)));
    expect(answer.headers.get("set-cookie")).toMatch(/^session=; .*Max-Age=0/);
  });

  it("answers 401 without a cookie, with a tampered one or an expired one", async () => {
    const session = sessionOf(await logIn(serverEnv.APP_PASSWORD));
    expect((await logOut()).status).toBe(401);
    expect((await logOut(`${session}x`)).status).toBe(401);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 181 * 24 * 60 * 60 * 1000);
    expect((await logOut(session)).status).toBe(401);
  });
});
