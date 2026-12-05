import "client-only";
import type { SongRef, SongText } from "@/shared/api";

// status 0: no answer at all (offline).
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type WriteAnswer =
  { sha: string | null } | { conflict: SongText | null };

async function call(method: string, path: string, body?: object) {
  const response = await fetch(new URL(path, location.origin), {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body && JSON.stringify(body),
  }).catch(() => {
    throw new ApiError(0, "No connection to the server.");
  });
  if (response.ok || response.status === 409) return response;
  const { message } = await read<{ message?: string }>(response).catch(() => ({
    message: undefined,
  }));
  throw new ApiError(
    response.status,
    message ?? `The server answered ${response.status}.`,
  );
}

const read = <T>(response: Response): Promise<T> =>
  response.json().catch(() => {
    throw new ApiError(
      response.status,
      "The server's answer could not be read.",
    );
  });

export async function listSongs() {
  return (await read<{ songs: SongRef[] }>(await call("GET", "/api/songs")))
    .songs;
}

export async function readSongs(shas: string[]) {
  const response = await call("POST", "/api/songs/batch", { shas });
  return (await read<{ songs: SongText[] }>(response)).songs;
}

async function written(response: Response): Promise<WriteAnswer> {
  if (response.status === 204) return { sha: null };
  if (response.status === 409) {
    return {
      conflict: (await read<{ remote: SongText | null }>(response)).remote,
    };
  }
  return { sha: (await read<{ sha: string }>(response)).sha };
}

export const saveSong = async (
  path: string,
  text: string,
  baseSha: string | null,
) => written(await call("PUT", "/api/songs/file", { path, text, baseSha }));

export const deleteSong = async (path: string, baseSha: string) =>
  written(await call("DELETE", "/api/songs/file", { path, baseSha }));
