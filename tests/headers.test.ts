import { afterEach, describe, expect, it, vi } from "vitest";

async function headers(env: string) {
  vi.stubEnv("NODE_ENV", env);
  vi.resetModules();
  const { default: config } = await import("../next.config");
  const rules = await config.headers!();
  const all = rules.find((rule) => rule.source === "/:path*")!;
  return Object.fromEntries(all.headers.map(({ key, value }) => [key, value]));
}

const policy = (csp: string) =>
  Object.fromEntries(
    csp.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values.join(" ")];
    }),
  );

afterEach(() => vi.unstubAllEnvs());

describe("the headers of every page and API answer", () => {
  it("keep the page to its own scripts, styles and requests, out of frames", async () => {
    const sent = await headers("production");
    expect(policy(sent["Content-Security-Policy"]!)).toEqual({
      "default-src": "'self'",
      "script-src": "'self' 'unsafe-inline'",
      "style-src": "'self' 'unsafe-inline'",
      "img-src": "'self' blob: data:",
      "font-src": "'self'",
      "object-src": "'none'",
      "base-uri": "'self'",
      "form-action": "'self'",
      "frame-ancestors": "'none'",
    });
    expect(sent).toMatchObject({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });

  it("let React's debugging use eval in development only", async () => {
    const sent = await headers("development");
    expect(policy(sent["Content-Security-Policy"]!)["script-src"]).toBe(
      "'self' 'unsafe-inline' 'unsafe-eval'",
    );
  });
});
