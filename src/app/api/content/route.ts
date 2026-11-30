import { readOverlay } from "@/lib/server/content";

// Read on every request: what the team publishes shows without a rebuild.
export const dynamic = "force-dynamic";

/** What the team added, changed or hid. Nothing private: the catalogue is public. */
export async function GET() {
  return Response.json(await readOverlay(), {
    headers: { "cache-control": "no-store" },
  });
}
