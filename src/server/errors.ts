import "server-only";
import type { z } from "zod";
import { GitHubError } from "./github-client";

export const apiError = (status: number, error: string, message: string) =>
  Response.json({ error, message }, { status });

// zod names the field and the rule, never the value, so no song text gets into the answer.
export const invalidRequest = (error: z.ZodError) =>
  apiError(
    400,
    "invalid_request",
    error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; "),
  );

// One JSON line per failure for Vercel's logs; never the token, password or song text.
export async function answer(route: string, handle: () => Promise<Response>) {
  try {
    return await handle();
  } catch (error) {
    if (!(error instanceof GitHubError)) throw error;
    const line = { code: "github_unavailable", status: 502, route };
    console.error(JSON.stringify({ ...line, github: error.status }));
    return apiError(
      502,
      "github_unavailable",
      "GitHub did not answer as expected. Try again later.",
    );
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>) {
  const body = schema.safeParse(await request.json().catch(() => null));
  return body.success ? body.data : invalidRequest(body.error);
}
