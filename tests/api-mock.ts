import { http } from "msw";
import { beforeEach } from "vitest";
import * as login from "@/app/api/login/route";
import * as logout from "@/app/api/logout/route";
import * as file from "@/app/api/songs/file/route";
import * as batch from "@/app/api/songs/batch/route";
import * as songs from "@/app/api/songs/route";
import { newSessionCookie } from "@/server/session";
import { withFakeGitHub } from "./github-mock";
import { withServerEnv } from "./server-env";

export const APP = "http://localhost";

type Handler = (request: Request) => Promise<Response>;
const routes: Record<string, Record<string, Handler>> = {
  "/api/login": login,
  "/api/logout": logout,
  "/api/songs": songs,
  "/api/songs/batch": batch,
  "/api/songs/file": file,
};

// The API as the phone sees it: the real route handlers with the fake GitHub behind them,
// logged in unless a test logs out. Tests can wrap forward() to act while a request runs.
export function withFakeApi(files: Record<string, string>) {
  withServerEnv();
  const api = { loggedIn: true, calls: [] as string[], running: 0, most: 0 };

  async function forward(request: Request) {
    const { pathname } = new URL(request.url);
    const handle = routes[pathname]?.[request.method];
    if (!handle) return new Response(null, { status: 404 });
    api.calls.push(`${request.method} ${pathname}`);
    api.most = Math.max(api.most, ++api.running);
    try {
      const headers = new Headers(request.headers);
      headers.set("origin", APP);
      if (api.loggedIn) {
        const cookie = await newSessionCookie(request);
        headers.set("cookie", cookie.split(";")[0]!);
      }
      const body = request.method === "GET" ? undefined : await request.text();
      return await handle(
        new Request(request.url, { method: request.method, headers, body }),
      );
    } finally {
      api.running--;
    }
  }

  const fake = withFakeGitHub(
    files,
    http.all(`${APP}/api/*`, ({ request }) => forward(request)),
  );
  beforeEach(() => {
    Object.assign(api, { loggedIn: true, calls: [], running: 0, most: 0 });
  });
  return { ...fake, api, forward };
}
