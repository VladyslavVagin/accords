import { http, type RequestHandler } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { createFakeGitHub } from "./e2e/fake-github/fake-github.ts";

export const REPO_API = "https://api.github.com/repos/owner/songs";

type Call = {
  method: string;
  path: string;
  headers: Headers;
  body: Record<string, unknown> | null;
};

// Every GitHub call goes to a fresh fake GitHub per test; tests add their own answers with server.use.
export function withFakeGitHub(
  files: Record<string, string | Uint8Array>,
  ...handlers: RequestHandler[]
) {
  const state = { github: createFakeGitHub(files), calls: [] as Call[] };
  const server = setupServer(
    http.all(`${REPO_API}/*`, async ({ request }) => {
      const url = new URL(request.url);
      state.calls.push({
        method: request.method,
        path:
          url.pathname.slice(new URL(REPO_API).pathname.length) + url.search,
        headers: request.headers,
        body:
          request.method === "GET"
            ? null
            : ((await request.clone().json()) as Record<string, unknown>),
      });
      return state.github.handle(request);
    }),
    ...handlers,
  );
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
  beforeEach(() => {
    state.github = createFakeGitHub(files);
    state.calls = [];
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return { server, state };
}
