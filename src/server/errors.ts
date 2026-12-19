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
    // The services handle a missing song themselves; a 401, 403 or 404 left over means the token,
    // repository or branch is wrong.
    const refused = [401, 403, 404].includes(error.status);
    const [status, code, message] = refused
      ? [500, "github_refused", "GitHub refuses the app's token or repository."]
      : [
          502,
          "github_unavailable",
          "GitHub did not answer as expected. Try again later.",
        ];
    console.error(
      JSON.stringify({ code, status, route, github: error.status }),
    );
    return apiError(status, code, message);
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>) {
  const body = schema.safeParse(await request.json().catch(() => null));
  return body.success ? body.data : invalidRequest(body.error);
}
