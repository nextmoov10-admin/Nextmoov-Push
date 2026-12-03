import { fromPerfmaster } from "@/lib/attribution";
import { requireUser } from "@/lib/server/auth";
import { keepAttribution, keptAttribution, reportToPerfmaster } from "@/lib/server/attribution";
import { reply } from "@/lib/server/path-orders";
import { tooMany } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

/** A new account, confirmed within the day: an old player signing in again is not a sign-up. */
const SIGNUP_WINDOW_MS = 24 * 3_600_000;
const nameOf = (v: unknown) =>
  typeof v === "string" ? v.replace(/[^\p{L}\s'’-]/gu, "").replace(/\s+/g, " ").trim().split(" ")[0].slice(0, 40) : "";

/**
 * Called when a player is signed in on the path (back from Google or from the e-mail link):
 * the account is confirmed. Keeps the origin from the nm_attrib cookie if the account has none,
 * then reports the sign-up to PERFMASTER, once ("signup:<id>", which PERFMASTER deduplicates).
 */
export async function POST(request: Request) {
  if (tooMany(request, 30, "path-attribution")) return reply({ error: "too_many" }, 429);
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  const stored = body.attrib ? await keepAttribution(user.id, body.attrib) : false;
  const confirmed = Boolean(user.email_confirmed_at ?? user.confirmed_at);
  const isNew = Date.now() - new Date(user.created_at).getTime() < SIGNUP_WINDOW_MS;
  let reported = false;
  if (confirmed && isNew) {
    const kept = await keptAttribution(user.id);
    if (fromPerfmaster(kept)) {
      const meta = user.user_metadata ?? {};
      const prenom = nameOf(meta.given_name ?? meta.first_name ?? meta.full_name ?? meta.name) || nameOf(body.prenom);
      await reportToPerfmaster({ event: "signup", meta: kept ?? {}, prenom: prenom || null, stripeEventId: `signup:${user.id}` });
      reported = true;
    }
  }
  return reply({ ok: true, stored, reported });
}
