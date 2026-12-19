import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("the web app manifest", () => {
  it("starts the app at its page, without an address of a screen, as an app of its own", () => {
    // The app opens again what was typed only at its page (#/), so the start has no hash.
    expect(manifest()).toMatchObject({
      name: "Accords",
      start_url: "/",
      scope: "/",
      display: "standalone",
    });
  });

  it("has icons for the home screen, one with room to be cut round", () => {
    const { icons = [] } = manifest();
    expect(icons.map(({ sizes, purpose }) => [sizes, purpose])).toEqual([
      ["192x192", "any"],
      ["512x512", "any"],
      ["512x512", "maskable"],
    ]);
    for (const { src } of icons) expect(existsSync(`public${src}`)).toBe(true);
  });
});
