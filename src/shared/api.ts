import { z } from "zod";
import { isSafeSongPath } from "../domain/song-name";

const MAX_TEXT_BYTES = 256 * 1024;

const sha = z.string().regex(/^[0-9a-f]{40}$/, "not a git sha");
const songPath = z
  .string()
  .refine(isSafeSongPath, "not a song path a PC can check out");
const songText = z
  .string()
  .refine(
    (text) => new TextEncoder().encode(text).length <= MAX_TEXT_BYTES,
    "larger than 256 KB",
  );

export const loginRequest = z.object({ password: z.string().max(1000) });
export const batchRequest = z.object({ shas: z.array(sha).min(1).max(100) });
export const saveRequest = z.object({
  path: songPath,
  text: songText,
  baseSha: sha.nullable(),
});
export const deleteRequest = z.object({ path: songPath, baseSha: sha });

export type SongRef = { path: string; sha: string };
export type SongText = { sha: string; text: string };
