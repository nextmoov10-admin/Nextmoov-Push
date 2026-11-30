import { requireAdmin } from "@/lib/server/content";
import { trafficDays } from "@/lib/server/traffic";

export const dynamic = "force-dynamic";

/** Where visitors come from, day by day. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    return Response.json({ days: await trafficDays() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error(`admin traffic: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return Response.json({ error: "service_unavailable" }, { status: 503 });
  }
}
