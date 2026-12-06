import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutoScroll } from "./useAutoScroll";

// Frames run only when a test plays them, as a browser runs them only while the page shows.
const frames = new Map<number, FrameRequestCallback>();
let ids = 0;
let now = 0;
function play(ms: number) {
  for (const end = now + ms; now < end;) {
    now += 16;
    const due = [...frames.values()];
    frames.clear();
    act(() => due.forEach((frame) => frame(now)));
  }
}

// The test DOM has no layout: a box 400 px tall around the song, which stops at its end.
// Safari with its bars collapsed reports a shorter view than it shows.
function songInBox(height: number, reported = 400) {
  const box = document.createElement("div");
  box.style.overflowY = "auto";
  let top = 0;
  Object.defineProperties(box, {
    scrollHeight: { value: height },
    clientHeight: { value: reported },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, height - 400));
      },
    },
  });
  const song = document.createElement("section");
  box.append(song);
  document.body.append(box);
  return { box, song: { current: song } };
}

function autoScroll(speed: number, height = 1000, reported = 400) {
  const { box, song } = songInBox(height, reported);
  const onEnd = vi.fn();
  const hook = renderHook(
    (props: { speed: number }) => useAutoScroll(song, props.speed, onEnd),
    { initialProps: { speed } },
  );
  const toggle = () => act(() => hook.result.current.toggle());
  const running = () => hook.result.current.running;
  return { box, onEnd, hook, toggle, running };
}

describe("useAutoScroll", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => {
      frames.set(++ids, frame);
      return ids;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  });
  afterEach(() => {
    frames.clear();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    const page = document.scrollingElement!;
    page.scrollTop = 0;
    Reflect.deleteProperty(page, "scrollHeight");
    Reflect.deleteProperty(page, "clientHeight");
  });

  it("scrolls the box around the song at the given speed until stopped", () => {
    const { box, toggle, running } = autoScroll(50);
    play(1000);
    expect(box.scrollTop).toBe(0);

    toggle();
    expect(running()).toBe(true);
    play(2000);
    expect(box.scrollTop).toBeGreaterThanOrEqual(98);
    expect(box.scrollTop).toBeLessThanOrEqual(100);

    toggle();
    const stopped = box.scrollTop;
    play(2000);
    expect(box.scrollTop).toBe(stopped);
  });

  it("takes up a new speed while it runs", () => {
    const { box, hook, toggle } = autoScroll(50);
    toggle();
    play(1000);
    const slow = box.scrollTop;
    hook.rerender({ speed: 200 });
    play(1000);
    expect(box.scrollTop - slow).toBeGreaterThanOrEqual(190);
  });

  it("stops at the end and says so", () => {
    const { box, onEnd, toggle, running } = autoScroll(300);
    toggle();
    play(5000);
    expect(running()).toBe(false);
    expect(onEnd).toHaveBeenCalledOnce();
    expect(box.scrollTop).toBe(600);
  });

  it("does not count the time the page was hidden", () => {
    const { box, toggle } = autoScroll(50);
    toggle();
    play(160);
    const before = box.scrollTop;
    now += 30_000;
    play(16);
    expect(box.scrollTop - before).toBeLessThanOrEqual(5);
  });

  it("waits while the user scrolls, then goes on from there", () => {
    const { box, toggle, running } = autoScroll(50);
    toggle();
    play(500);
    box.scrollTop = 300;
    play(300);
    expect(box.scrollTop).toBe(300);
    play(1000);
    expect(box.scrollTop).toBeGreaterThan(300);
    expect(running()).toBe(true);
  });

  it("starts again from the top at the end, and not at all when nothing scrolls", () => {
    const { box, toggle, running } = autoScroll(50);
    box.scrollTop = 600;
    toggle();
    expect(box.scrollTop).toBe(0);
    expect(running()).toBe(true);

    const short = autoScroll(50, 400);
    short.toggle();
    expect(short.running()).toBe(false);
  });

  it("knows the end when the browser reports a shorter view than it shows", () => {
    const { box, toggle } = autoScroll(50, 1000, 350);
    box.scrollTop = 600;
    toggle();
    expect(box.scrollTop).toBe(0);
  });

  it("scrolls the page when nothing around the song scrolls", () => {
    const song = document.createElement("section");
    document.body.append(song);
    const page = document.scrollingElement as HTMLElement;
    Object.defineProperties(page, {
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 800, configurable: true },
    });
    const { result } = renderHook(() =>
      useAutoScroll({ current: song }, 100, () => {}),
    );
    act(() => result.current.toggle());
    play(1000);
    expect(page.scrollTop).toBeGreaterThan(90);
  });
});
