import { fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePinchZoom } from "./usePinchZoom";

const fingers = (...xs: number[]) => ({
  touches: xs.map((clientX) => ({ clientX, clientY: 0 })),
  cancelable: true,
});

function pinchable(size = 18) {
  const box = document.createElement("div");
  document.body.append(box);
  const setSize = vi.fn();
  const hook = renderHook(
    ({ size }) => usePinchZoom({ current: box }, size, setSize),
    {
      initialProps: { size },
    },
  );
  return { box, setSize, hook };
}

describe("usePinchZoom", () => {
  afterEach(() => document.body.replaceChildren());

  it("scales the size from where a two-finger pinch began", () => {
    const { box, setSize } = pinchable();
    fireEvent.touchStart(box, fingers(100, 200));
    fireEvent.touchMove(box, fingers(50, 250));
    expect(setSize).toHaveBeenLastCalledWith(36);
    fireEvent.touchMove(box, fingers(125, 175));
    expect(setSize).toHaveBeenLastCalledWith(9);
  });

  it("keeps the page itself from zooming during a pinch", () => {
    const { box } = pinchable();
    fireEvent.touchStart(box, fingers(100, 200));
    expect(fireEvent.touchMove(box, fingers(50, 250))).toBe(false);
  });

  it("leaves one-finger scrolling alone", () => {
    const { box, setSize } = pinchable();
    fireEvent.touchStart(box, fingers(100));
    expect(fireEvent.touchMove(box, fingers(150))).toBe(true);
    expect(setSize).not.toHaveBeenCalled();
  });

  it("ignores a pinch whose fingers start at one point", () => {
    const { box, setSize } = pinchable();
    fireEvent.touchStart(box, fingers(100, 100));
    fireEvent.touchMove(box, fingers(50, 250));
    expect(setSize).not.toHaveBeenCalled();
  });

  it("starts each pinch from the size at that moment", () => {
    const { box, setSize, hook } = pinchable();
    hook.rerender({ size: 24 });
    fireEvent.touchStart(box, fingers(100, 200));
    fireEvent.touchMove(box, fingers(50, 250));
    expect(setSize).toHaveBeenLastCalledWith(48);
  });
});
