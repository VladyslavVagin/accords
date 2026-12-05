import "server-only";
import { config } from "./config";
import { apiError } from "./errors";

const NAME = "session";
const MAX_AGE = 180 * 24 * 60 * 60;

const hmacKey = (secret: string) =>
  crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );

const sign = async (key: CryptoKey, text: string) =>
  new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)),
  );

// verify compares in constant time, so the password cannot be guessed a character at a time.
export async function samePassword(given: string) {
  const { APP_PASSWORD, SESSION_SECRET } = config();
  const key = await hmacKey(SESSION_SECRET);
  const expected = await sign(key, APP_PASSWORD);
  const text = new TextEncoder().encode(given);
  return crypto.subtle.verify("HMAC", key, expected, text);
}

// Without Secure on http://localhost, where browsers would drop a Secure cookie.
const setCookie = (request: Request, value: string, maxAge: number) =>
  `${NAME}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax` +
  (new URL(request.url).protocol === "https:" ? "; Secure" : "");

// The password is part of the key, so changing it or the secret logs every device out.
async function sessionKey() {
  const { SESSION_SECRET, APP_PASSWORD } = config();
  return hmacKey(`${SESSION_SECRET}\n${APP_PASSWORD}`);
}

export async function newSessionCookie(request: Request) {
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE;
  const signature = Buffer.from(await sign(await sessionKey(), `${expires}`));
  return setCookie(
    request,
    `${expires}.${signature.toString("base64url")}`,
    MAX_AGE,
  );
}

export const endSessionCookie = (request: Request) => setCookie(request, "", 0);

function cookie(request: Request) {
  const pairs = request.headers.get("cookie")?.split(/;\s*/) ?? [];
  return pairs
    .find((pair) => pair.startsWith(`${NAME}=`))
    ?.slice(NAME.length + 1);
}

async function validSession(request: Request) {
  const match = /^(\d+)\.([\w-]{43})$/.exec(cookie(request) ?? "");
  if (!match) return false;
  const [, expires = "", signature = ""] = match;
  if (Number(expires) * 1000 <= Date.now()) return false;
  const bytes = Buffer.from(signature, "base64url");
  const text = new TextEncoder().encode(expires);
  return crypto.subtle.verify("HMAC", await sessionKey(), bytes, text);
}

export async function requireSession(request: Request) {
  if (await validSession(request)) return null;
  return apiError(401, "not_logged_in", "Log in to see the songs.");
}

// Writes must come from the app's own page as JSON (CSRF protection on top of SameSite).
export function checkWrite(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return apiError(
      403,
      "forbidden",
      "This request did not come from the app.",
    );
  }
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json\b/.test(type)) {
    return apiError(415, "invalid_request", "Send the request as JSON.");
  }
  return null;
}

export const refuseWrite = async (request: Request) =>
  (await requireSession(request)) ?? checkWrite(request);
