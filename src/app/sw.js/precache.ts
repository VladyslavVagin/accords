import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { worker } from "./worker";

// Every file of the build and of public/, by the address the page asks for it at.
export async function precached(root = process.cwd()) {
  const files = async (folder: string, at: string) => {
    // Read by the build only, so not traced into the server.
    const base = join(/*turbopackIgnore: true*/ root, folder);
    const entries = await readdir(/*turbopackIgnore: true*/ base, {
      recursive: true,
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = relative(base, join(entry.parentPath, entry.name));
        return `${at}/${path.split(sep).join("/")}`;
      });
  };
  return [
    ...(await files(".next/static", "/_next/static")),
    ...(await files("public", "")),
    "/manifest.webmanifest",
  ].sort();
}

// A build puts its files in a folder named anew, so every build makes a new worker, which the
// browser then installs beside the one at work.
export function serviceWorker(files: string[]) {
  const version = createHash("sha256")
    .update(files.join("\n"))
    .digest("hex")
    .slice(0, 12);
  return `(${worker.toString()})(self, ${JSON.stringify(version)}, ${JSON.stringify(files)});\n`;
}
