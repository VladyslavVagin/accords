import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { worker } from "./worker";

// Every file of the build and of public/, by its address.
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

// Every build makes a new worker, which the browser then installs beside the one at work: the
// build's folder is named anew, or with a deployment ID (Skew Protection) kept, so the ID counts.
// Next writes the ID into the server code, false when there is none.
export function serviceWorker(files: string[]) {
  const version = createHash("sha256")
    .update(`${process.env.NEXT_DEPLOYMENT_ID || ""}\n${files.join("\n")}`)
    .digest("hex")
    .slice(0, 12);
  return `(${worker.toString()})(self, ${JSON.stringify(version)}, ${JSON.stringify(files)});\n`;
}
