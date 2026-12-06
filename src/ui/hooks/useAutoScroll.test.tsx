import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutoScroll } from "./useAutoScroll";

// The test DOM has no layout: a box that scrolls 600 px, with the song inside it.
function songInBox() {
  const box = document.createElement("div");
  box.style.overflowY = "auto";
  Object.defineProperties(box, {
    scrollHeight: { value: 1000 },
    clientHeight: { value: 400 },
  });
  const song = document.createElement("section");
  box.append(song);
  document.body.append(box);
  return { box, song: { current: song } };
}

describe("useAutoScroll", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("scrolls the box around the song at the given speed until stopped", () => {
    const { box, song } = songInBox();
    const { result } = renderHook(() => useAutoScroll(song, 50));
    act(() => vi.advanceTimersByTime(1000));
    expect(box.scrollTop).toBe(0);

    act(() => result.current.toggle());
    expect(result.current.running).toBe(true);
    act(() => vi.advanceTimersByTime(2000));
    expect(box.scrollTop).toBeGreaterThanOrEqual(95);
    expect(box.scrollTop).toBeLessThanOrEqual(100);

    act(() => result.current.toggle());
    const stopped = box.scrollTop;
    act(() => vi.advanceTimersByTime(2000));
    expect(box.scrollTop).toBe(stopped);
  });

  it("stops at the end of the song", () => {
    const { box, song } = songInBox();
    const { result } = renderHook(() => useAutoScroll(song, 300));
    act(() => result.current.toggle());
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.running).toBe(false);
    expect(box.scrollTop).toBeGreaterThanOrEqual(599);
    expect(box.scrollTop).toBeLessThanOrEqual(600);
  });

  it("scrolls the page when nothing around the song scrolls", () => {
    const song = document.createElement("section");
    document.body.append(song);
    const page = document.scrollingElement as HTMLElement;
    Object.defineProperties(page, {
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 800, configurable: true },
    });
    const { result } = renderHook(() => useAutoScroll({ current: song }, 100));
    act(() => result.current.toggle());
    act(() => vi.advanceTimersByTime(1000));
    expect(page.scrollTop).toBeGreaterThan(90);
    act(() => result.current.toggle());
    page.scrollTop = 0;
    Reflect.deleteProperty(page, "scrollHeight");
    Reflect.deleteProperty(page, "clientHeight");
  });
});
