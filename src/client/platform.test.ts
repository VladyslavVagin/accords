import { describe, expect, it, vi } from "vitest";
import { keepScreenOn, keepStorage } from "./platform";

const storage = (persisted: boolean, granted: boolean) => ({
  persisted: vi.fn(async () => persisted),
  persist: vi.fn(async () => granted),
});

describe("persistent storage", () => {
  it("asks the browser to keep the songs unless it already does", async () => {
    const kept = storage(true, false);
    expect(await keepStorage(kept)).toBe(true);
    expect(kept.persist).not.toHaveBeenCalled();

    const asked = storage(false, true);
    expect(await keepStorage(asked)).toBe(true);
    expect(asked.persist).toHaveBeenCalledOnce();

    expect(await keepStorage(storage(false, false))).toBe(false);
  });

  it("does without in a browser that cannot keep storage", async () => {
    expect(await keepStorage(undefined)).toBe(false);
  });
});

function wakeLocks(refuse = false) {
  const held: { released: boolean }[] = [];
  const request = vi.fn(async () => {
    if (refuse) throw new DOMException("Not allowed", "NotAllowedError");
    const lock = {
      released: false,
      release: vi.fn(async () => {
        lock.released = true;
      }),
    };
    held.push(lock);
    return lock as unknown as WakeLockSentinel;
  });
  return { request, held };
}

function page(state: DocumentVisibilityState = "visible") {
  const target = new EventTarget();
  return Object.assign(target, { visibilityState: state });
}

function show(screen: ReturnType<typeof page>, state: DocumentVisibilityState) {
  screen.visibilityState = state;
  screen.dispatchEvent(new Event("visibilitychange"));
}

describe("screen wake lock", () => {
  it("keeps the screen on until stopped", async () => {
    const locks = wakeLocks();
    const stop = keepScreenOn(locks, page());
    await vi.waitFor(() => expect(locks.held).toHaveLength(1));
    expect(locks.request).toHaveBeenCalledWith("screen");
    stop();
    await vi.waitFor(() => expect(locks.held[0]!.released).toBe(true));
  });

  it("asks again when the page comes back, since the browser lets go when it hides", async () => {
    const locks = wakeLocks();
    const screen = page("hidden");
    const stop = keepScreenOn(locks, screen);
    expect(locks.request).not.toHaveBeenCalled();
    show(screen, "visible");
    show(screen, "hidden");
    show(screen, "visible");
    await vi.waitFor(() => expect(locks.held).toHaveLength(2));
    stop();
    show(screen, "visible");
    await vi.waitFor(() => expect(locks.held[1]!.released).toBe(true));
    expect(locks.request).toHaveBeenCalledTimes(2);
  });

  it("lets go of a lock that arrives after it was stopped", async () => {
    const locks = wakeLocks();
    keepScreenOn(locks, page())();
    await vi.waitFor(() => expect(locks.held[0]?.released).toBe(true));
  });

  it("does without in a browser that refuses or has no wake lock", async () => {
    const refused = wakeLocks(true);
    keepScreenOn(refused, page())();
    await vi.waitFor(() => expect(refused.request).toHaveBeenCalled());
    expect(() => keepScreenOn(undefined, page())()).not.toThrow();
  });
});
