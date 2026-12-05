import "server-only";
import { z } from "zod";

const schema = z.object({
  GITHUB_TOKEN: z.string(),
  GITHUB_REPO: z.string().regex(/^[\w.-]+\/[\w.-]+$/, "owner/name"),
  GITHUB_BRANCH: z.string(),
  SONGS_FOLDER: z.string().default(""),
  GITHUB_API_URL: z.url().default("https://api.github.com"),
  APP_PASSWORD: z.string().min(12),
  SESSION_SECRET: z.string().min(32),
});

export type Config = z.infer<typeof schema>;

// A setting copied empty from .env.example arrives as "", so it counts as unset.
export function config(env: Record<string, string | undefined> = process.env) {
  const set = Object.fromEntries(Object.entries(env).filter(([, v]) => v));
  const result = schema.safeParse(set);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `${issue.path.join(".")}: ${issue.message}`,
  );
  throw new Error(
    `Accords settings are missing or wrong. ${problems.join("; ")}`,
  );
}
