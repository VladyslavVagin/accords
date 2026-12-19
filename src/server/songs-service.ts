import "server-only";
import { isSafeSongPath } from "@/domain/song-name";
import type { SongRef, SongText } from "@/shared/api";
import { config } from "./config";
import {
  deleteFile,
  GitHubError,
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
    .filter(({ path }) => path.startsWith(prefix))
    .map(({ path, sha }) => ({ path: path.slice(prefix.length), sha }))
    .filter(({ path }) => isSafeSongPath(path));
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
    if ((remote?.sha ?? null) !== baseSha) return { conflict: remote };
    // Untouched, so GitHub still has the phone's base version: no conflict.
    // A 409 then means another commit moved the branch at the same moment; anything else is GitHub trouble.
    if (result.status === 409 && attempt === 0) continue;
    throw new GitHubError(result.status);
  }
}

export const saveSong = (path: string, text: string, baseSha: string | null) =>
  oneAtATime(async () => {
    const full = folder() + path;
    // GitHub makes a song deleted there again from an update naming its old sha.
    if (baseSha && !(await readFile(full))) return { conflict: null };
    return write(full, baseSha, text, () => writeFile(full, text, baseSha));
  });

export const deleteSong = (path: string, baseSha: string) =>
  oneAtATime(() => {
    const full = folder() + path;
    return write(full, baseSha, null, () => deleteFile(full, baseSha));
  });
