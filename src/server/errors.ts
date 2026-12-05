import "server-only";

export const apiError = (status: number, error: string, message: string) =>
  Response.json({ error, message }, { status });
