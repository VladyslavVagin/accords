import { createHash } from "node:crypto";

type Body = { content?: string; sha?: string };

const reply = (status: number, body: unknown) =>
  Response.json(body, { status });
const notFound = () => reply(404, { message: "Not Found" });
const sha1 = (...parts: (string | Buffer)[]) => {
  const hash = createHash("sha1");
  for (const part of parts) hash.update(part);
  return hash.digest("hex");
};
const toBase64 = (content: Buffer) =>
  content.toString("base64").replace(/.{1,60}/g, "$&\n");

/** In-memory stand-in for the GitHub REST calls the app uses (one repository, one branch). */
export function createFakeGitHub(seed: Record<string, string | Uint8Array>) {
  const blobs = new Map<string, Buffer>();
  const files = new Map<string, string>();
  let commits = 0;

  const write = (path: string, content: Buffer) => {
    const sha = sha1(`blob ${content.length}\0`, content);
    blobs.set(sha, content);
    files.set(path, sha);
    return sha;
  };
  const commit = () => ({ sha: sha1(`commit ${++commits}`) });

  for (const [path, content] of Object.entries(seed)) {
    write(
      path,
      Buffer.from(
        typeof content === "string"
          ? new TextEncoder().encode(content)
          : content,
      ),
    );
  }

  function tree(recursive: boolean) {
    const folders = new Set(
      [...files.keys()].flatMap((path) =>
        path
          .split("/")
          .slice(0, -1)
          .map((_, i, parts) => parts.slice(0, i + 1).join("/")),
      ),
    );
    const entries = [
      ...[...folders].map((path) => ({
        path,
        mode: "040000",
        type: "tree",
        sha: sha1(`tree ${path}`),
      })),
      ...[...files].map(([path, sha]) => ({
        path,
        mode: "100644",
        type: "blob",
        sha,
        size: blobs.get(sha)?.length ?? 0,
      })),
    ]
      .filter((entry) => recursive || !entry.path.includes("/"))
      .sort((a, b) => (a.path < b.path ? -1 : 1));
    return reply(200, { tree: entries, truncated: false });
  }

  function blob(sha: string) {
    const content = blobs.get(sha);
    if (!content) return notFound();
    return reply(200, {
      sha,
      size: content.length,
      encoding: "base64",
      content: toBase64(content),
    });
  }

  async function contents(method: string, path: string, request: Request) {
    const current = files.get(path);
    const name = path.split("/").at(-1);

    if (method === "GET") {
      const content = current && blobs.get(current);
      if (!content) return notFound();
      return reply(200, {
        type: "file",
        name,
        path,
        sha: current,
        size: content.length,
        encoding: "base64",
        content: toBase64(content),
      });
    }

    const body = (await request.json()) as Body;
    if (method === "DELETE" && !current) return notFound();
    if (current && !body.sha) {
      return reply(422, {
        message: 'Invalid request.\n\n"sha" wasn\'t supplied.',
      });
    }
    // Like GitHub, a PUT naming a sha makes a file deleted meanwhile again.
    if (current && body.sha !== current) {
      return reply(409, { message: `${path} does not match ${body.sha}` });
    }

    if (method === "DELETE") {
      files.delete(path);
      return reply(200, { content: null, commit: commit() });
    }
    if (method === "PUT") {
      const sha = write(path, Buffer.from(body.content ?? "", "base64"));
      return reply(current ? 200 : 201, {
        content: { name, path, sha },
        commit: commit(),
      });
    }
    return notFound();
  }

  async function handle(request: Request): Promise<Response> {
    try {
      return await answer(request);
    } catch {
      return reply(400, { message: "Problems parsing JSON" });
    }
  }

  async function answer(request: Request): Promise<Response> {
    if (!request.headers.get("authorization")) {
      return reply(401, { message: "Requires authentication" });
    }
    const { pathname, searchParams } = new URL(request.url);
    const match = pathname.match(
      /^\/repos\/[^/]+\/[^/]+\/(git\/trees|git\/blobs|contents)\/(.+)$/,
    );
    if (!match) return notFound();
    const [, route, rest = ""] = match;

    if (route === "contents") {
      return contents(request.method, decodeURIComponent(rest), request);
    }
    if (request.method !== "GET") return notFound();
    return route === "git/trees"
      ? tree(searchParams.has("recursive"))
      : blob(rest);
  }

  // Changes made on the PC, straight into the repository.
  const pc = {
    edit: (path: string, text: string) => write(path, Buffer.from(text)),
    remove: (path: string) => files.delete(path),
    read: (path: string) => {
      const sha = files.get(path);
      return sha && blobs.get(sha)?.toString();
    },
  };

  return { handle, pc };
}
