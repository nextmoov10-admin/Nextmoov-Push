import { recordHit } from "@/lib/server/traffic";

export const dynamic = "force-dynamic";

const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|node|axios|scrapy/i;
// A page seen at most every half second per visitor: a loop cannot flood the counts.
const last = new Map<string, number>();

/** One page seen, told by the page itself. Answers nothing worth reading. */
export async function POST(request: Request) {
  const done = new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  try {
    const agent = request.headers.get("user-agent") ?? "";
    if (!agent || BOT.test(agent)) return done;
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
    const now = Date.now();
    if (now - (last.get(ip) ?? 0) < 500) return done;
    last.set(ip, now);
    if (last.size > 5000) for (const [key, at] of last) if (now - at > 60_000) last.delete(key);
    const body = JSON.parse((await request.text()).slice(0, 2000)) as Record<string, unknown>;
    const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
    const path = text(body.p, 200);
    // The team's own screens are not traffic.
    if (!path.startsWith("/") || path.startsWith("/admin") || path.startsWith("/api")) return done;
    recordHit(
      { path, query: text(body.q, 400), referrer: text(body.r, 400), host: request.headers.get("host") ?? "" },
      { ip, agent },
    );
  } catch {
    // An unreadable message is simply not counted.
  }
  return done;
}
