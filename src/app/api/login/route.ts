import { loginRequest } from "@/shared/api";
import { apiError, readBody } from "@/server/errors";
import { checkWrite, newSessionCookie, samePassword } from "@/server/session";

export async function POST(request: Request) {
  const refused = checkWrite(request);
  if (refused) return refused;
  const body = await readBody(request, loginRequest);
  if (body instanceof Response) return body;
  if (!(await samePassword(body.password))) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return apiError(401, "wrong_password", "Wrong password.");
  }
  const cookie = await newSessionCookie(request);
  return new Response(null, { status: 204, headers: { "Set-Cookie": cookie } });
}
