import { checkWrite, endSessionCookie, requireSession } from "@/server/session";

export async function POST(request: Request) {
  const refused = (await requireSession(request)) ?? checkWrite(request);
  if (refused) return refused;
  const cookie = endSessionCookie(request);
  return new Response(null, { status: 204, headers: { "Set-Cookie": cookie } });
}
