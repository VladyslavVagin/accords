import "server-only";
import { config } from "./config";

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message = `GitHub answered ${status}`,
  ) {
    super(message);
  }
}

export type WriteResult =
  { ok: true; sha: string | null } | { ok: false; status: number };

const RETRIES = 2;
const TIMEOUT = 10_000;

const busy = (response: Response) =>
  response.status >= 500 ||
  response.status === 429 ||
  (response.status === 403 &&
    response.headers.get("x-ratelimit-remaining") === "0");

async function call(method: string, path: string, body?: object) {
  const { GITHUB_API_URL, GITHUB_REPO, GITHUB_TOKEN } = config();
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(
      `${GITHUB_API_URL}/repos/${GITHUB_REPO}${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${GITHUB_TOKEN}`,
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
          ...(body && { "content-type": "application/json" }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT),
      },
    ).catch(() => null);
    if (response && !busy(response)) return response;
    if (attempt === RETRIES) throw new GitHubError(response?.status ?? 0);
    await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
  }
}

async function json<T>(response: Response): Promise<T> {
  if (!response.ok) throw new GitHubError(response.status);
  try {
    return (await response.json()) as T;
  } catch {
    throw new GitHubError(response.status, "GitHub's answer could not be read");
  }
}

// Old songs from a PC may be UTF-16 or Windows-1251 rather than UTF-8.
export function decodeText(bytes: Uint8Array): string {
  const utf16 =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? "utf-16le"
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? "utf-16be"
        : null;
  if (utf16) return new TextDecoder(utf16).decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

const fromBase64 = (content: string) =>
  decodeText(Buffer.from(content, "base64"));
const contents = (path: string) =>
  `/contents/${path.split("/").map(encodeURIComponent).join("/")}`;

export async function listFiles() {
  const branch = encodeURIComponent(config().GITHUB_BRANCH);
  const { tree, truncated } = await json<{
    tree: { path: string; type: string; sha: string }[];
    truncated: boolean;
  }>(await call("GET", `/git/trees/${branch}?recursive=1`));
  if (truncated)
    throw new GitHubError(200, "GitHub sent only part of the file list");
  return tree
    .filter((entry) => entry.type === "blob")
    .map(({ path, sha }) => ({ path, sha }));
}

export async function readBlob(sha: string) {
  const blob = await json<{ content: string }>(
    await call("GET", `/git/blobs/${sha}`),
  );
  return fromBase64(blob.content);
}

export async function readFile(path: string) {
  const branch = encodeURIComponent(config().GITHUB_BRANCH);
  const response = await call("GET", `${contents(path)}?ref=${branch}`);
  if (response.status === 404) {
    // GitHub answers 404 for a missing branch or repository too; only then is it trouble.
    await json(await call("GET", `/git/trees/${branch}`));
    return null;
  }
  const file = await json<{ sha: string; content: string }>(response);
  return { sha: file.sha, text: fromBase64(file.content) };
}

// 404, 409 and 422 tell the songs service what changed on GitHub; anything else is trouble.
async function written(response: Response): Promise<WriteResult> {
  if ([404, 409, 422].includes(response.status)) {
    return { ok: false, status: response.status };
  }
  const body = await json<{ content: { sha: string } | null }>(response);
  return { ok: true, sha: body.content?.sha ?? null };
}

export async function writeFile(
  path: string,
  text: string,
  sha: string | null,
) {
  const body = {
    message: `${sha ? "Edit" : "Add"} ${path}`,
    content: Buffer.from(text).toString("base64"),
    branch: config().GITHUB_BRANCH,
    ...(sha && { sha }),
  };
  return written(await call("PUT", contents(path), body));
}

export async function deleteFile(path: string, sha: string) {
  const body = {
    message: `Delete ${path}`,
    sha,
    branch: config().GITHUB_BRANCH,
  };
  return written(await call("DELETE", contents(path), body));
}
