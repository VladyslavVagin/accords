import { loginRequest } from "@/shared/api";
import { apiError } from "@/server/errors";
import { checkWrite, newSessionCookie, samePassword } from "@/server/session";

export async function POST(request: Request) {
  const refused = checkWrite(request);
  if (refused) return refused;
  const body = loginRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "invalid_request", "Send { password }.");
  }
  if (!(await samePassword(body.data.password))) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return apiError(401, "wrong_password", "Wrong password.");
  }
  const cookie = await newSessionCookie(request);
  return new Response(null, { status: 204, headers: { "Set-Cookie": cookie } });
}
