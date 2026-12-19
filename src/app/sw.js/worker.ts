// What the worker uses of its global scope, given to it so that a test can give its own.
type Waiting = { waitUntil: (promise: Promise<unknown>) => void };
type Fetching = {
  request: Request;
  respondWith: (answer: Promise<Response>) => void;
};
export type Scope = {
  location: { origin: string };
  caches: CacheStorage;
  skipWaiting: () => Promise<void>;
  addEventListener(
    type: "install" | "activate",
    listener: (event: Waiting) => void,
  ): void;
  addEventListener(type: "fetch", listener: (event: Fetching) => void): void;
  addEventListener(
    type: "message",
    listener: (event: { data: unknown }) => void,
  ): void;
};

// The page and the files of one build, kept so that the app starts without internet. It is sent
// as text (route.ts), so it uses only what it is given and the worker's own globals.
export function worker(scope: Scope, version: string, files: string[]) {
  const kept = `accords-${version}`;

  scope.addEventListener("install", (event) =>
    event.waitUntil(
      scope.caches.open(kept).then((cache) => cache.addAll(["/", ...files])),
    ),
  );

  // A new version waits for the user's Reload, so a page never meets the files of another build.
  scope.addEventListener("message", (event) => {
    if (event.data === "reload") void scope.skipWaiting();
  });

  scope.addEventListener("activate", (event) =>
    event.waitUntil(
      scope.caches
        .keys()
        .then((names) =>
          Promise.all(
            names
              .filter((name) => name !== kept)
              .map((name) => scope.caches.delete(name)),
          ),
        ),
    ),
  );

  // The songs (/api) are always asked for, and kept by the app itself. The build's chunks have
  // their content in their names, so what is asked after a name (?dpl=) can be left out.
  scope.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (
      request.method !== "GET" ||
      url.origin !== scope.location.origin ||
      url.pathname.startsWith("/api/")
    ) {
      return;
    }
    event.respondWith(
      scope.caches
        .match(request, {
          cacheName: kept,
          ignoreSearch: url.pathname.startsWith("/_next/static/"),
        })
        .then((found) => found ?? fetch(request)),
    );
  });
}
