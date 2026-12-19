import "client-only";
import { z } from "zod";
import type { Draft } from "@/domain/new-song";
import type { LocalSong } from "./db";

const KEY = "accords.unsaved";

const draft: z.ZodType<Draft> = z.object({
  artist: z.string(),
  title: z.string(),
  key: z.string(),
  tags: z.string(),
  text: z.string(),
});

const song: z.ZodType<LocalSong> = z.object({
  path: z.string(),
  baseSha: z.string().nullable(),
  text: z.string(),
  state: z.enum(["synced", "modified", "new", "deleted", "conflict"]),
  rev: z.number(),
  remote: z.object({ sha: z.string(), text: z.string() }).nullish(),
  updatedAt: z.number(),
});

// The song as the editor opened it, so a save still ends in a conflict if GitHub changed it since;
// the New song form as it started, so leaving it still asks first.
const unsaved = z.discriminatedUnion("screen", [
  z.object({ screen: z.literal("edit"), seen: song, text: z.string() }),
  z.object({ screen: z.literal("new"), draft, form: draft }),
]);

export type Unsaved = z.infer<typeof unsaved>;
export type Kept<Screen> = Extract<Unsaved, { screen: Screen }>;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readUnsaved(storage?: Store): Unsaved | null {
  try {
    const text = (storage ?? localStorage).getItem(KEY);
    return text === null ? null : unsaved.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

// null forgets it.
export function keepUnsaved(value: Unsaved | null, storage?: Store) {
  try {
    if (value) (storage ?? localStorage).setItem(KEY, JSON.stringify(value));
    else (storage ?? localStorage).removeItem(KEY);
  } catch (error) {
    console.error(error);
  }
}
