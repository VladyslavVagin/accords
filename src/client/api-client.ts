import "client-only";
import { z } from "zod";
import {
  conflictAnswer,
  savedAnswer,
  type SongText,
  songsAnswer,
  textsAnswer,
} from "@/shared/api";

// A stalled request would otherwise hold the sync lock in every tab.
const TIMEOUT = 30_000;
const errorAnswer = z.object({ error: z.string(), message: z.string() });

// status 0: no answer at all (offline). code: the server's own name for the error, if it sent one.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

export type WriteAnswer =
  { sha: string | null } | { conflict: SongText | null };

const body = (response: Response) => response.json().catch(() => null);

async function read<T>(response: Response, schema: z.ZodType<T>) {
  const answer = schema.safeParse(await body(response));
  if (answer.success) return answer.data;
  throw new ApiError(response.status, "The server's answer could not be read.");
}

async function call(method: string, path: string, json?: object) {
  const response = await fetch(new URL(path, location.origin), {
    method,
    headers: json ? { "content-type": "application/json" } : {},
    body: json && JSON.stringify(json),
    signal: AbortSignal.timeout(TIMEOUT),
  }).catch(() => {
    throw new ApiError(0, "No connection to the server.");
  });
  if (response.ok || response.status === 409) return response;
  const error = errorAnswer.safeParse(await body(response));
  if (error.success) {
    throw new ApiError(response.status, error.data.message, error.data.error);
  }
  throw new ApiError(
    response.status,
    `The server answered ${response.status}.`,
  );
}

export async function login(password: string) {
  await call("POST", "/api/login", { password });
}

export async function logout() {
  // A body, as the server takes writes only as JSON.
  await call("POST", "/api/logout", {});
}

export async function listSongs() {
  return (await read(await call("GET", "/api/songs"), songsAnswer)).songs;
}

export async function readSongs(shas: string[]) {
  const response = await call("POST", "/api/songs/batch", { shas });
  return (await read(response, textsAnswer)).songs;
}

async function written(response: Response): Promise<WriteAnswer> {
  if (response.status === 204) return { sha: null };
  if (response.status === 409) {
    return { conflict: (await read(response, conflictAnswer)).remote };
  }
  return { sha: (await read(response, savedAnswer)).sha };
}

export const saveSong = async (
  path: string,
  text: string,
  baseSha: string | null,
) => written(await call("PUT", "/api/songs/file", { path, text, baseSha }));

export const deleteSong = async (path: string, baseSha: string) =>
  written(await call("DELETE", "/api/songs/file", { path, baseSha }));
