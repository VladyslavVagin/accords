import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  back,
  go,
  guardLeaving,
  parseRoute,
  routeHref,
  useRoute,
} from "./router";

const song = { screen: "song", path: "old/Тестовий гурт - Ранок.txt" } as const;
const edit = { ...song, screen: "edit" } as const;

beforeEach(() => {
  history.replaceState(null, "", "/");
});

describe("the address", () => {
  it("keeps the open song", () => {
    expect(routeHref(song)).toBe(
      `#/song/${encodeURIComponent("old/Тестовий гурт - Ранок.txt")}`,
    );
    expect(parseRoute(routeHref(song))).toEqual(song);
    expect(routeHref(edit)).toBe(
      `#/edit/${encodeURIComponent("old/Тестовий гурт - Ранок.txt")}`,
    );
    expect(parseRoute(routeHref(edit))).toEqual(edit);
    expect(routeHref({ screen: "new" })).toBe("#/new");
    expect(parseRoute("#/new")).toEqual({ screen: "new" });
    expect(routeHref({ screen: "settings" })).toBe("#/settings");
    expect(parseRoute("#/settings")).toEqual({ screen: "settings" });
    expect(parseRoute(routeHref({ screen: "library" }))).toEqual({
      screen: "library",
    });
  });

  it("opens the library for an address it does not know", () => {
    for (const hash of [
      "",
      "#/",
      "#/nothing",
      "#/song/",
      "#/song/%E0",
      "#/edit/%E0",
    ]) {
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

  it("goes back to the screen given from one opened by its address", () => {
    history.replaceState(null, "", routeHref(edit));
    const { result } = renderHook(useRoute);
    act(() => back(song));
    expect(result.current).toEqual(song);
  });

  it("takes the place of a screen opened by its address, Back still staying in the app", () => {
    history.replaceState(null, "", routeHref({ screen: "new" }));
    const { result } = renderHook(useRoute);
    act(() => go(song, { replace: true }));
    const leave = vi.spyOn(history, "back");
    act(() => back());
    expect(leave).not.toHaveBeenCalled();
    expect(result.current).toEqual({ screen: "library" });
  });

  it("leaves Next's own marks out of a place taken, so Next follows the address", () => {
    history.replaceState({ accords: true, __NA: true }, "", routeHref(song));
    go({ screen: "library" }, { replace: true });
    expect(history.state).toEqual({ accords: true });
    history.replaceState({ __NA: true }, "", routeHref({ screen: "new" }));
    go(song, { replace: true });
    expect(history.state).toBeNull();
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

describe("leaving a screen with changes", () => {
  let letGo = () => {};
  const open = (answer: boolean) => {
    go(song);
    go(edit);
    const ask = vi.fn(() => answer);
    letGo = guardLeaving(ask);
    return ask;
  };

  afterEach(() => letGo());

  it("asks first, and stays when told to", () => {
    const ask = open(false);
    const { result } = renderHook(useRoute);
    const entries = history.length;
    act(() => go({ screen: "library" }));
    act(() => back());
    expect(ask).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual(edit);
    expect(history.length).toBe(entries);
  });

  it("leaves once told to, and asks no more", async () => {
    const ask = open(true);
    const { result } = renderHook(useRoute);
    act(() => back());
    await waitFor(() => expect(result.current).toEqual(song));
    act(() => go(edit));
    act(() => go({ screen: "library" }));
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("comes back when the browser's Back is not to leave", async () => {
    const ask = open(false);
    const { result } = renderHook(useRoute);
    act(() => history.back());
    await waitFor(() => expect(ask).toHaveBeenCalled());
    // The browser also tells of the address changing: that asks no more.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ask).toHaveBeenCalledOnce();
    expect(result.current).toEqual(edit);
    expect(location.hash).toBe(routeHref(edit));
  });

  it("asks no more once the screen lets go", () => {
    const ask = open(false);
    letGo();
    go({ screen: "library" });
    expect(ask).not.toHaveBeenCalled();
    expect(location.hash).toBe(routeHref({ screen: "library" }));
  });
});
