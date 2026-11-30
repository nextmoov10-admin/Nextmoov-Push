import { createClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { plans } from "@/lib/plans";
import { getAdmin } from "@/lib/server/admin";
import { describeOrder, grantChosenContact, reply } from "@/lib/server/path-orders";
import { tooMany } from "@/lib/server/rate-limit";
import { siteUrl } from "@/lib/server/site";
import { getStripe } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";

/** The payment page of the path, found by its id: long, random, and known only to who received the link. */
async function find(id: unknown): Promise<Stripe.Checkout.Session | null> {
  if (typeof id !== "string" || !/^cs_(test|live)_[A-Za-z0-9]{20,200}$/.test(id)) return null;
  try {
    const session = await getStripe().checkout.sessions.retrieve(id);
    return session.metadata?.via === "path" ? session : null;
  } catch (error) {
    if ((error as { code?: string }).code === "resource_missing") return null;
    throw error;
  }
}
const stateOf = (s: Stripe.Checkout.Session) =>
  s.status === "complete" ? "paid" : s.status === "open" ? "open" : "expired";

/** What the parent's page and the thank-you page show. */
export async function GET(request: Request) {
  if (tooMany(request, 120, "path-order-read")) return reply({ error: "too_many" }, 429);
  try {
    const session = await find(new URL(request.url).searchParams.get("s"));
    if (!session) return reply({ error: "not_found" }, 404);
    const order = await describeOrder(session);
    const state = stateOf(session);
    return reply({
      ...order,
      state,
      priceCents: order.plan ? plans[order.plan].priceCents : null,
      moves: order.plan ? plans[order.plan].moves : null,
      url: state === "open" ? session.url : null,
    });
  } catch (error) {
    console.error(`path order: ${error instanceof Error ? error.message : "unknown error"}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

const mask = (email: string) => email.replace(/^(.).*(@.*)$/, "$1•••$2");

/** After payment: sends the player the link that opens their space. Asked again, it sends again. */
export async function POST(request: Request) {
  if (tooMany(request, 20, "path-order-grant")) return reply({ error: "too_many" }, 429);
  try {
    const body = (await request.json().catch(() => null)) as { s?: unknown } | null;
    const session = await find(body?.s);
    if (!session) return reply({ error: "not_found" }, 404);
    if (stateOf(session) !== "paid") return reply({ error: "not_paid" }, 409);
    // Normally done by the webhook; done here too so the player never waits for it.
    await grantChosenContact(session);
    const userId = session.metadata?.user_id ?? "";
    const { data, error } = await getAdmin().auth.admin.getUserById(userId);
    if (error || !data.user?.email) throw new Error("order without account");
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const sent = await anon.auth.signInWithOtp({
      email: data.user.email,
      options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/connexion/` },
    });
    // Asked twice within a minute, the first e-mail is still on its way.
    const waiting = sent.error?.status === 429;
    if (sent.error && !waiting) {
      console.error(`path order: link not sent (${sent.error.status})`);
      return reply({ sent: false, email: mask(data.user.email) });
    }
    return reply({ sent: true, email: mask(data.user.email) });
  } catch (error) {
    console.error(`path order: ${error instanceof Error ? error.message : "unknown error"}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
