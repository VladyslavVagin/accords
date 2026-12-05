import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, relative } from "node:path";
import { createFakeGitHub } from "./fake-github.ts";

const songs = join(import.meta.dirname, "../../fixtures/songs");
const github = createFakeGitHub(
  Object.fromEntries(
    readdirSync(songs, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const file = join(entry.parentPath, entry.name);
        return [
          relative(songs, file).replaceAll("\\", "/"),
          readFileSync(file),
        ];
      }),
  ),
);
const port = Number(process.env.PORT ?? 3101);

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  const response = await github.handle(
    new Request(`http://localhost${req.url}`, {
      method: req.method,
      headers: { authorization: req.headers.authorization ?? "" },
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    }),
  );
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => console.log(`Fake GitHub on http://localhost:${port}`));
