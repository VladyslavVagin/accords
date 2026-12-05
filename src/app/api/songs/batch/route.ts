import { batchRequest } from "@/shared/api";
import { answer, readBody } from "@/server/errors";
import { refuseWrite } from "@/server/session";
import { readSongs } from "@/server/songs-service";

export async function POST(request: Request) {
  const refused = await refuseWrite(request);
  if (refused) return refused;
  const body = await readBody(request, batchRequest);
  if (body instanceof Response) return body;
  return answer("POST /api/songs/batch", async () =>
    Response.json({ songs: await readSongs(body.shas) }),
  );
}
