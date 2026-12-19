import { describe, expect, it, vi } from "vitest";
import { keepScreenOn, keepStorage, watchForNewVersion } from "./platform";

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

function serviceWorkers({ controlled = true } = {}) {
  const registration = Object.assign(new EventTarget(), {
    waiting: null as EventTarget | null,
    installing: null as EventTarget | null,
    update: vi.fn(async () => {}),
  });
  const workers = Object.assign(new EventTarget(), {
    controller: controlled ? {} : null,
    register: vi.fn(async () => registration),
  });
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const onNew = vi.fn<(reload: () => void) => void>();
  const reload = vi.fn();
  const watch = () =>
    watchForNewVersion(
      onNew,
      workers as unknown as ServiceWorkerContainer,
      page as unknown as Document,
      reload,
    );
  return { registration, workers, page, onNew, reload, watch };
}
const newWorker = () =>
  Object.assign(new EventTarget(), { postMessage: vi.fn() });

describe("a new version of the app", () => {
  it("is offered once it is installed, and takes over when the user reloads", async () => {
    const { registration, workers, onNew, reload, watch } = serviceWorkers();
    await watch();
    expect(workers.register).toHaveBeenCalledWith("/sw.js");
    expect(onNew).not.toHaveBeenCalled();
    const next = newWorker();
    registration.installing = next;
    registration.dispatchEvent(new Event("updatefound"));
    registration.waiting = next;
    next.dispatchEvent(new Event("statechange"));
    expect(onNew).toHaveBeenCalledOnce();
    onNew.mock.calls[0]![0]();
    expect(next.postMessage).toHaveBeenCalledWith("reload");
    workers.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("is offered when it was already waiting as the app started", async () => {
    const { registration, onNew, watch } = serviceWorkers();
    registration.waiting = newWorker();
    await watch();
    expect(onNew).toHaveBeenCalledOnce();
  });

  it("is offered once, and Reload reaches the newest version waiting", async () => {
    const { registration, onNew, watch } = serviceWorkers();
    const older = newWorker();
    registration.waiting = older;
    await watch();
    const newer = newWorker();
    registration.installing = newer;
    registration.dispatchEvent(new Event("updatefound"));
    registration.waiting = newer;
    newer.dispatchEvent(new Event("statechange"));
    expect(onNew).toHaveBeenCalledOnce();
    onNew.mock.calls[0]![0]();
    expect(older.postMessage).not.toHaveBeenCalled();
    expect(newer.postMessage).toHaveBeenCalledWith("reload");
  });

  it("is not offered when the first worker installs: there is no old one", async () => {
    const { registration, onNew, watch } = serviceWorkers({
      controlled: false,
    });
    registration.waiting = newWorker();
    await watch();
    expect(onNew).not.toHaveBeenCalled();
  });

  it("is looked for whenever the app comes back to the screen", async () => {
    const { registration, page, watch } = serviceWorkers();
    await watch();
    page.visibilityState = "hidden";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(registration.update).not.toHaveBeenCalled();
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(registration.update).toHaveBeenCalledOnce();
  });

  it("is not looked for in a browser without service workers", async () => {
    const page = new EventTarget() as unknown as Document;
    await expect(
      watchForNewVersion(vi.fn(), undefined, page),
    ).resolves.toBeUndefined();
  });
});
