import "client-only";

type Persistence = Pick<StorageManager, "persist" | "persisted">;

// Without it the browser may clear the songs and unsent edits when space runs low.
export async function keepStorage(
  storage: Persistence | undefined = navigator.storage,
) {
  if (!storage) return false;
  return (await storage.persisted()) || storage.persist();
}

type Page = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

// The browser lets a wake lock go whenever the page is hidden, so it is asked for again on return.
export function keepScreenOn(
  locks: Pick<WakeLock, "request"> | undefined = navigator.wakeLock,
  page: Page = document,
) {
  let lock: Promise<WakeLockSentinel | void> | undefined;
  const request = () => {
    if (locks && page.visibilityState === "visible") {
      lock = locks.request("screen").catch(() => {});
    }
  };
  request();
  page.addEventListener("visibilitychange", request);
  return () => {
    page.removeEventListener("visibilitychange", request);
    void lock?.then((held) => held?.release());
  };
}

type Workers = Pick<
  ServiceWorkerContainer,
  "register" | "addEventListener" | "controller"
>;

// A new version waits for the user's Reload (see the worker), then takes over every tab, which
// reloads. The browser looks for one as the page opens; an app on the home screen may stay open
// for days, so it is looked for again whenever the app comes back.
export async function watchForNewVersion(
  onNew: (reload: () => void) => void,
  workers: Workers | undefined = navigator.serviceWorker,
  page: Page = document,
  reload = () => location.reload(),
) {
  if (!workers) return;
  const registration = await workers.register("/sw.js");
  // The first worker installed has no old one to wait for. One offer is enough: a version newer
  // still replaces the one waiting, and Reload goes to whichever waits then.
  let offered = false;
  const offer = () => {
    if (offered || !registration.waiting || !workers.controller) return;
    offered = true;
    onNew(() => registration.waiting?.postMessage("reload"));
  };
  offer();
  registration.addEventListener("updatefound", () =>
    registration.installing?.addEventListener("statechange", offer),
  );
  workers.addEventListener("controllerchange", reload);
  page.addEventListener("visibilitychange", () => {
    if (page.visibilityState === "visible") {
      registration.update().catch(() => {});
    }
  });
}
