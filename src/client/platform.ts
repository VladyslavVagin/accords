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
