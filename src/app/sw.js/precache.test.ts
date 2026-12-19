import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { precached, serviceWorker } from "./precache";

async function project(files: string[]) {
  const root = await mkdtemp(join(tmpdir(), "accords-"));
  for (const file of files) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), "");
  }
  return root;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the service worker's files", () => {
  it("are the build's and public ones, by the address the page asks for", async () => {
    const root = await project([
      ".next/static/chunks/app.js",
      ".next/static/b1/_buildManifest.js",
      ".next/server/app/page.js",
      "public/icon-192.png",
    ]);
    expect(await precached(root)).toEqual([
      "/_next/static/b1/_buildManifest.js",
      "/_next/static/chunks/app.js",
      "/icon-192.png",
      "/manifest.webmanifest",
    ]);
  });

  it("make a worker that runs on its own, new with other files", () => {
    const text = serviceWorker(["/a.js"]);
    expect(serviceWorker(["/a.js"])).toBe(text);
    expect(serviceWorker(["/b.js"])).not.toBe(text);
    // With a deployment ID the build's folder keeps its name, though the page may have changed.
    vi.stubEnv("NEXT_DEPLOYMENT_ID", "dpl_2");
    expect(serviceWorker(["/a.js"])).not.toBe(text);
    const events: string[] = [];
    new Function("self", text)({
      addEventListener: (type: string) => events.push(type),
    });
    expect(events).toEqual(["install", "message", "activate", "fetch"]);
  });
});
