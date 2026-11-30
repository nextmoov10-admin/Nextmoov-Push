import { requireAdmin } from "@/lib/server/content";
import { adminStats } from "@/lib/server/stats";

export const dynamic = "force-dynamic";

/** The dashboard of /admin. `?fresh=1` reads everything again instead of the five-minute copy. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    const fresh = new URL(request.url).searchParams.get("fresh") === "1";
    return Response.json(await adminStats(fresh), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error(`admin stats: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return Response.json({ error: "service_unavailable" }, { status: 503 });
  }
}
