import { fromPerfmaster } from "@/lib/attribution";
import { requireUser } from "@/lib/server/auth";
import { keepAttribution, keptAttribution, reportToPerfmaster } from "@/lib/server/attribution";
import { reply } from "@/lib/server/path-orders";
import { tooMany } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

/**
 * A signed-in player's origin (from the nm_attrib cookie), sent back after Google sign-in.
 * Kept only when the account has none yet; a sign-up from PERFMASTER is reported once.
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
  const stored = await keepAttribution(user.id, body.attrib);
  // Only a new account counts as a sign-up: an old player signing in again is not one.
  const isNew = Date.now() - new Date(user.created_at).getTime() < 30 * 60_000;
  if (stored && isNew) {
    const kept = await keptAttribution(user.id);
    if (fromPerfmaster(kept))
      await reportToPerfmaster({ event: "signup", meta: kept ?? {}, email: user.email, stripeEventId: `signup:${user.id}` });
  }
  return reply({ ok: true, stored });
}
