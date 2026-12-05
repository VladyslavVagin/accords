import "server-only";
import type { SongRef, SongText } from "@/shared/api";
import { config } from "./config";
import {
  deleteFile,
  listFiles,
  readBlob,
  readFile,
  writeFile,
  type WriteResult,
} from "./github-client";

export type WriteOutcome =
  { sha: string | null } | { conflict: SongText | null };

// The app's paths are inside SONGS_FOLDER; GitHub's paths start with it.
function folder() {
  const name = config().SONGS_FOLDER.replace(/^\/+|\/+$/g, "");
  return name ? `${name}/` : "";
}

export async function listSongs(): Promise<SongRef[]> {
  const prefix = folder();
  return (await listFiles())
    .filter(({ path }) => path.startsWith(prefix) && path.endsWith(".txt"))
    .map(({ path, sha }) => ({ path: path.slice(prefix.length), sha }));
}

export async function readSongs(shas: string[]): Promise<SongText[]> {
  const songs: SongText[] = [];
  for (let i = 0; i < shas.length; i += 8) {
    const group = shas.slice(i, i + 8);
    songs.push(
      ...(await Promise.all(
        group.map(async (sha) => ({ sha, text: await readBlob(sha) })),
      )),
    );
  }
  return songs;
}

// GitHub's contents API refuses parallel commits, so writes wait for each other.
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}

// ours is the text we want on GitHub, or null for a delete.
async function write(
  path: string,
  baseSha: string | null,
  ours: string | null,
  send: () => Promise<WriteResult>,
): Promise<WriteOutcome> {
  for (let attempt = 0; ; attempt++) {
    const result = await send();
    if (result.ok) return { sha: result.sha };
    const remote = await readFile(path);
    if ((remote?.text ?? null) === ours) return { sha: remote?.sha ?? null };
    // The file is untouched, so another commit moved the branch at the same moment.
    const untouched = (remote?.sha ?? null) === baseSha;
    if (result.status === 409 && untouched && attempt === 0) continue;
    return { conflict: remote };
  }
}

export const saveSong = (path: string, text: string, baseSha: string | null) =>
  oneAtATime(() => {
    const full = folder() + path;
    return write(full, baseSha, text, () => writeFile(full, text, baseSha));
  });

export const deleteSong = (path: string, baseSha: string) =>
  oneAtATime(() => {
    const full = folder() + path;
    return write(full, baseSha, null, () => deleteFile(full, baseSha));
  });
