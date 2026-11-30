import { getAdmin } from "@/lib/server/admin";
import { removeByToken } from "@/lib/server/notices";
import { tooMany } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";


/**
 * Someone listed in the Réseau asks to be taken out. Nothing is removed here: anyone could
 * type someone else's number. The team checks the request in /admin, then removes.
 */
export async function POST(request: Request) {
  // A handful of requests per address and per hour is plenty for a real person.
  if (tooMany(request, 5, "removal")) return reply({ error: "too_many" }, 429);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return reply({ error: "invalid" }, 400);
  // The personal link of an information message: its holder is the person, so it applies at once.
  if (typeof body.token === "string") {
    try {
      return (await removeByToken(body.token)) ? reply({ ok: true, removed: true }) : reply({ error: "unknown_link" }, 404);
    } catch (e) {
      console.error(`removal link: ${(e as { code?: string }).code ?? (e as Error).message}`);
      return reply({ error: "service_unavailable" }, 503);
    }
  }
  // Filled only by robots: answer as if all went well.
  if (text(body.website, 200)) return reply({ ok: true });
  const name = text(body.name, 120);
  const value = text(body.value, 200);
  const replyEmail = text(body.email, 160).toLowerCase();
  if (name.length < 2 || value.length < 3) return reply({ error: "invalid" }, 400);
  if (replyEmail && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(replyEmail)) return reply({ error: "invalid" }, 400);
  const { error } = await getAdmin().from("removal_requests").insert({
    name,
    club: text(body.club, 160),
    value,
    reply_email: replyEmail,
    message: text(body.message, 600),
  });
  if (error) {
    console.error(`removal: ${error.code}`);
    return reply({ error: "service_unavailable" }, 503);
  }
  return reply({ ok: true });
}
