import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLayout } from "./useLayout";

let width = 390;
const listeners = new Set<() => void>();

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => {
    const min = Number(/min-width: (\d+)px/.exec(query)![1]);
    return {
      get matches() {
        return width >= min;
      },
      addEventListener: (_: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) =>
        listeners.delete(listener),
    };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const resize = (to: number) => {
  width = to;
  listeners.forEach((listener) => listener());
};

it("shows one screen on a phone and two panes from 1024 px", () => {
  width = 390;
  const { result } = renderHook(useLayout);
  expect(result.current).toBe("one");
  act(() => resize(1023));
  expect(result.current).toBe("one");
  act(() => resize(1024));
  expect(result.current).toBe("two");
  act(() => resize(800));
  expect(result.current).toBe("one");
});
