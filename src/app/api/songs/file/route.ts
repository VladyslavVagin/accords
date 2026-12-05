import { deleteRequest, saveRequest } from "@/shared/api";
import { answer, readBody } from "@/server/errors";
import { refuseWrite } from "@/server/session";
import {
  deleteSong,
  saveSong,
  type WriteOutcome,
} from "@/server/songs-service";

const answerWrite = (
  outcome: WriteOutcome,
  done: (sha: string | null) => Response,
) =>
  "conflict" in outcome
    ? Response.json(
        {
          error: "conflict",
          message: "The song changed on GitHub too.",
          remote: outcome.conflict,
        },
        { status: 409 },
      )
    : done(outcome.sha);

export async function PUT(request: Request) {
  const refused = await refuseWrite(request);
  if (refused) return refused;
  const body = await readBody(request, saveRequest);
  if (body instanceof Response) return body;
  return answer("PUT /api/songs/file", async () =>
    answerWrite(await saveSong(body.path, body.text, body.baseSha), (sha) =>
      Response.json({ sha }),
    ),
  );
}

export async function DELETE(request: Request) {
  const refused = await refuseWrite(request);
  if (refused) return refused;
  const body = await readBody(request, deleteRequest);
  if (body instanceof Response) return body;
  return answer("DELETE /api/songs/file", async () =>
    answerWrite(
      await deleteSong(body.path, body.baseSha),
      () => new Response(null, { status: 204 }),
    ),
  );
}
