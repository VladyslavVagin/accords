import { z } from "zod";
import { isSafeSongPath } from "../domain/song-name";

const MAX_TEXT_BYTES = 256 * 1024;

const sha = z.string().regex(/^[0-9a-f]{40}$/, "not a git sha");
const songPath = z
  .string()
  .refine(isSafeSongPath, "not a song path a PC can check out");
export const fitsGitHub = (text: string) =>
  new TextEncoder().encode(text).length <= MAX_TEXT_BYTES;

const songText = z.string().refine(fitsGitHub, "larger than 256 KB");

export const loginRequest = z.object({ password: z.string().max(1000) });
export const batchRequest = z.object({ shas: z.array(sha).min(1).max(100) });
export const saveRequest = z.object({
  path: songPath,
  text: songText,
  baseSha: sha.nullable(),
});
export const deleteRequest = z.object({ path: songPath, baseSha: sha });

const songRef = z.object({ path: z.string(), sha: z.string() });
const songVersion = z.object({ sha: z.string(), text: z.string() });
export const songsAnswer = z.object({ songs: z.array(songRef) });
export const textsAnswer = z.object({ songs: z.array(songVersion) });
export const savedAnswer = z.object({ sha: z.string() });
export const conflictAnswer = z.object({ remote: songVersion.nullable() });

export type SongRef = z.infer<typeof songRef>;
export type SongText = z.infer<typeof songVersion>;
