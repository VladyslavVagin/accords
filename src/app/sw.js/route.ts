import { precached, serviceWorker } from "./precache";

// Made once by the build, from the files it made.
export const dynamic = "force-static";

export async function GET() {
  return new Response(serviceWorker(await precached()), {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
}
