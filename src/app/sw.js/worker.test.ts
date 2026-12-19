import { afterEach, describe, expect, it, vi } from "vitest";
import { type Scope, worker } from "./worker";

const ORIGIN = "https://accords.test";

// Caches by name, each a map of URL to answer, as CacheStorage keeps them.
function fakeCaches(start: Record<string, string[]> = {}) {
  const all = new Map(
    Object.entries(start).map(([name, urls]) => [
      name,
      new Map(urls.map((url) => [url, `kept ${url}`])),
    ]),
  );
  return {
    all,
    open: async (name: string) => {
      const cache = all.get(name) ?? new Map<string, string>();
      all.set(name, cache);
      return {
        addAll: async (urls: string[]) => {
          for (const each of urls) cache.set(each, `kept ${each}`);
        },
      };
    },
    keys: async () => [...all.keys()],
    delete: async (name: string) => all.delete(name),
    match: async (
      request: RequestInfo | URL,
      { cacheName, ignoreSearch }: MultiCacheQueryOptions = {},
    ) => {
      const { pathname, search } = new URL(
        request instanceof Request ? request.url : request,
        ORIGIN,
      );
      const kept = all
        .get(cacheName!)
        ?.get(ignoreSearch ? pathname : pathname + search);
      return kept === undefined ? undefined : new Response(kept);
    },
  };
}

function start(caches = fakeCaches()) {
  const listeners = new Map<string, (event: never) => void>();
  const scope = {
    location: { origin: ORIGIN },
    caches,
    skipWaiting: vi.fn(async () => {}),
    addEventListener: (type: string, listener: (event: never) => void) =>
      listeners.set(type, listener),
  } as unknown as Scope;
  worker(scope, "v2", ["/_next/static/chunks/app.js", "/icon-192.png"]);
  const send = async (type: string, event: object = {}) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.get(type)!({
      waitUntil: (promise: Promise<unknown>) => (done = promise),
      ...event,
    } as never);
    await done;
  };
  // What the worker answers, or undefined when it leaves the request to the browser.
  const fetching = async (path: string, init?: RequestInit) => {
    let answer: Promise<Response> | undefined;
    listeners.get("fetch")!({
      request: new Request(new URL(path, ORIGIN), init),
      respondWith: (response: Promise<Response>) => (answer = response),
    } as never);
    return answer && (await (await answer).text());
  };
  return { scope, caches, send, fetching };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the service worker", () => {
  it("keeps the page and the build's files when it installs", async () => {
    const { caches, send } = start();
    await send("install");
    expect([...caches.all.get("accords-v2")!.keys()]).toEqual([
      "/",
      "/_next/static/chunks/app.js",
      "/icon-192.png",
    ]);
  });

  it("answers from what it kept, and asks the network for the rest", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (request: Request) => new Response(`network ${request.url}`)),
    );
    const { send, fetching } = start();
    await send("install");
    expect(await fetching("/")).toBe("kept /");
    expect(await fetching("/_next/static/chunks/app.js")).toBe(
      "kept /_next/static/chunks/app.js",
    );
    expect(await fetching("/favicon.ico")).toBe(
      `network ${ORIGIN}/favicon.ico`,
    );
    expect(await fetching("/?login")).toBe(`network ${ORIGIN}/?login`);
  });

  // With a deployment ID (Skew Protection) the page asks for each file with ?dpl=<id> after it.
  it("finds the build's files whatever is asked after them", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("network")),
    );
    const { send, fetching } = start();
    await send("install");
    expect(await fetching("/_next/static/chunks/app.js?dpl=abc")).toBe(
      "kept /_next/static/chunks/app.js",
    );
  });

  it("leaves the songs' requests, writes and other sites to the browser", async () => {
    const { send, fetching } = start();
    await send("install");
    expect(await fetching("/api/songs")).toBeUndefined();
    expect(await fetching("/", { method: "POST", body: "{}" })).toBeUndefined();
    expect(await fetching("https://example.com/")).toBeUndefined();
  });

  it("takes over only when the user reloads, then drops the old version", async () => {
    const { scope, caches, send } = start(
      fakeCaches({ "accords-v1": ["/"], "accords-v2": ["/"] }),
    );
    await send("message", { data: "something else" });
    expect(scope.skipWaiting).not.toHaveBeenCalled();
    await send("message", { data: "reload" });
    expect(scope.skipWaiting).toHaveBeenCalledOnce();
    await send("activate");
    expect([...caches.all.keys()]).toEqual(["accords-v2"]);
  });
});
