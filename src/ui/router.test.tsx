import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { back, go, parseRoute, routeHref, useRoute } from "./router";

const song = { screen: "song", path: "old/Тестовий гурт - Ранок.txt" } as const;

beforeEach(() => {
  history.replaceState(null, "", "/");
});

describe("the address", () => {
  it("keeps the open song", () => {
    expect(routeHref(song)).toBe(
      `#/song/${encodeURIComponent("old/Тестовий гурт - Ранок.txt")}`,
    );
    expect(parseRoute(routeHref(song))).toEqual(song);
    expect(parseRoute(routeHref({ screen: "library" }))).toEqual({
      screen: "library",
    });
  });

  it("opens the library for an address it does not know", () => {
    for (const hash of ["", "#/", "#/nothing", "#/song/", "#/song/%E0"]) {
      expect(parseRoute(hash)).toEqual({ screen: "library" });
    }
  });
});

describe("moving between screens", () => {
  it("follows the address and goes back to the screen before", async () => {
    const { result } = renderHook(useRoute);
    expect(result.current).toEqual({ screen: "library" });
    act(() => go(song));
    expect(result.current).toEqual(song);
    expect(location.hash).toBe(routeHref(song));
    act(() => back());
    await waitFor(() => expect(result.current).toEqual({ screen: "library" }));
    expect(location.hash).toBe("");
  });

  it("adds no step to Back when the screen is already open", () => {
    const entries = history.length;
    go(song);
    go(song);
    expect(history.length).toBe(entries + 1);
  });

  it("goes to the library from a song opened by its address", () => {
    history.replaceState(null, "", routeHref(song));
    const { result } = renderHook(useRoute);
    expect(result.current).toEqual(song);
    const entries = history.length;
    act(() => back());
    expect(result.current).toEqual({ screen: "library" });
    expect(history.length).toBe(entries);
  });

  it("can take the open screen's place, so Back skips it", () => {
    go(song);
    const { result } = renderHook(useRoute);
    const entries = history.length;
    act(() => go({ screen: "library" }, { replace: true }));
    expect(result.current).toEqual({ screen: "library" });
    expect(history.length).toBe(entries);
    expect(history.state).toEqual({ accords: true });
  });
});
