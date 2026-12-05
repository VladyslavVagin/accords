import { answer } from "@/server/errors";
import { requireSession } from "@/server/session";
import { listSongs } from "@/server/songs-service";

export async function GET(request: Request) {
  const refused = await requireSession(request);
  if (refused) return refused;
  return answer("GET /api/songs", async () =>
    Response.json({ songs: await listSongs() }),
  );
}
