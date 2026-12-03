import { randomUUID } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { getAdmin } from "@/lib/server/admin";
import { isOwner, requireAdmin } from "@/lib/server/content";
import { getStripe } from "@/lib/server/stripe";
import { adminPlayers, forgetStats } from "@/lib/server/stats";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const refuse = (message: string, status = 400) => reply({ error: "invalid", message }, status);

/** Every account, with its offer, its balance and its activity. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    const fresh = new URL(request.url).searchParams.get("fresh") === "1";
    return reply({ players: await adminPlayers(fresh), owner: isOwner(user) });
  } catch (e) {
    console.error(`admin players: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

/** Offers Moovs to a player: a gesture after a problem, a test account, a partner. */
export async function POST(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return refuse("Demande illisible.");
  }
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (body.action === "grant" || body.action === "revoke" || body.action === "delete")
    return team(user, body.action, userId);
  if (body.action !== "gift") return refuse("Action inconnue.");
  const moves = body.moves;
  const reason = typeof body.reason === "string" ? body.reason.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return refuse("Joueur inconnu.");
  if (typeof moves !== "number" || !Number.isInteger(moves) || moves < 1 || moves > 200)
    return refuse("Nombre de Moovs : un entier entre 1 et 200.");
  try {
    const admin = getAdmin();
    const { data: found, error: readError } = await admin.auth.admin.getUserById(userId);
    if (readError || !found.user) return refuse("Joueur inconnu.", 404);
    const { error } = await admin.rpc("credit_moves", {
      p_user: userId,
      p_amount: moves,
      p_kind: "gift",
      p_reference: `gift:${randomUUID()}`,
      p_label: reason ? `Offert par NextMoov : ${reason}` : "Offert par NextMoov",
    });
    if (error) {
      // The base refuses the kind « gift » until its migration is applied.
      if (error.code === "23514")
        return refuse("La base n’accepte pas encore les Moovs offerts : la mise à jour du 28 novembre reste à appliquer.", 409);
      throw error;
    }
    forgetStats();
    console.log(`admin gift: ${moves} Moovs, by ${user.id}`);
    return reply({ ok: true });
  } catch (e) {
    console.error(`admin gift: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

/** Owner only: opens or closes /admin for an account, or erases the account. */
async function team(owner: User, action: "grant" | "revoke" | "delete", userId: string) {
  if (!isOwner(owner)) return refuse("Seul le compte propriétaire peut faire cela.", 403);
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return refuse("Compte inconnu.");
  if (userId === owner.id) return refuse("Tu ne peux pas faire cela sur ton propre compte.");
  try {
    const admin = getAdmin();
    const { data: found, error: readError } = await admin.auth.admin.getUserById(userId);
    if (readError || !found.user) return refuse("Compte inconnu.", 404);
    const target = found.user;
    if (action === "delete") {
      if (isOwner(target)) return refuse("Un compte propriétaire ne se supprime pas d’ici.");
      // A running subscription would keep charging a player who no longer has an account. Stripe
      // is asked directly: the local row is missing when a notification was lost, or when an
      // order was paid a moment ago.
      const { data: sub, error: subError } = await admin
        .from("subscriptions")
        .select("stripe_subscription_id, status")
        .eq("user_id", userId)
        .maybeSingle();
      if (subError) throw subError;
      const { data: customer, error: customerError } = await admin
        .from("stripe_customers")
        .select("stripe_customer_id")
        .eq("user_id", userId)
        .maybeSingle();
      if (customerError) throw customerError;
      const running = new Set<string>();
      if (sub?.stripe_subscription_id && sub.status !== "canceled") running.add(sub.stripe_subscription_id);
      if (customer?.stripe_customer_id) {
        const listed = await getStripe().subscriptions.list({ customer: customer.stripe_customer_id, status: "all", limit: 20 });
        for (const s of listed.data) if (!["canceled", "incomplete_expired"].includes(s.status)) running.add(s.id);
      }
      for (const id of running) {
        try {
          await getStripe().subscriptions.cancel(id);
        } catch (e) {
          // Already gone at Stripe: nothing left to stop.
          if ((e as { code?: string }).code !== "resource_missing") throw e;
        }
      }
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw error;
    } else {
      if (action === "grant" && !target.email_confirmed_at)
        return refuse("Ce compte n’a pas encore confirmé son adresse e-mail.", 409);
      const { error } = await admin.auth.admin.updateUserById(userId, {
        app_metadata: { ...target.app_metadata, admin: action === "grant" },
      });
      if (error) throw error;
    }
    forgetStats();
    console.log(`admin team: ${action} ${userId}, by ${owner.id}`);
    return reply({ ok: true });
  } catch (e) {
    console.error(`admin team: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
