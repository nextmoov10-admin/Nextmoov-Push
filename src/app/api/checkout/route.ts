import { checkoutTerms, consentRecord } from "@/lib/server/terms";
import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { isActiveStatus, packs, plans, type PackId, type PlanId } from "@/lib/plans";
import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";
import { memberAccess } from "@/lib/server/billing";
import { ensureCustomer } from "@/lib/server/customers";
import { siteUrl } from "@/lib/server/site";
import { getStripe, priceIdFor } from "@/lib/server/stripe";

const fail = (status: number, error: string) =>
  Response.json({ error }, { status });

/** Opens Stripe Checkout for a plan or a pack, or sends an active subscriber to the portal. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let product: unknown;
  try {
    const body: unknown = await request.json();
    product =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as { product?: unknown }).product
        : undefined;
  } catch {
    return fail(400, "invalid_json");
  }
  if (typeof product !== "string") return fail(400, "unknown_product");
  const isPlan = Object.hasOwn(plans, product);
  if (!isPlan && !Object.hasOwn(packs, product))
    return fail(400, "unknown_product");

  try {
    if (isPlan) {
      const { data, error } = await getAdmin()
        .from("subscriptions")
        .select("status")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw new Error(`subscriptions read: ${error.code}`);
      if (data && isActiveStatus(data.status))
        return Response.json({ portal: true });
    }

    // Recharges come on top of a subscription, never instead of one.
    if (!isPlan && !(await memberAccess(user))) return fail(403, "subscription_required");

    const lookupKey = isPlan
      ? plans[product as PlanId].lookupKey
      : packs[product as PackId].lookupKey;
    const site = siteUrl();
    const [customer, price] = await Promise.all([
      ensureCustomer(user.id, user.email),
      priceIdFor(lookupKey),
    ]);
    const stripe = getStripe();

    // The webhook may not have recorded a subscription yet: ask Stripe too.
    if (isPlan) {
      const subs = await stripe.subscriptions.list({
        customer,
        status: "all",
        limit: 100,
      });
      if (subs.data.some((s) => isActiveStatus(s.status)))
        return Response.json({ portal: true });
    }

    const recent = await stripe.checkout.sessions.list({ customer, limit: 100 });
    // Two different plans must not both get paid.
    const expireOtherPlans = async (sessions: Stripe.Checkout.Session[]) => {
      const others = sessions.filter(
        (s) =>
          s.status === "open" &&
          s.mode === "subscription" &&
          s.metadata?.product !== product,
      );
      await Promise.all(
        others.map((s) => stripe.checkout.sessions.expire(s.id).catch(() => {})),
      );
      return others.length;
    };
    if (isPlan) await expireOtherPlans(recent.data);

    const reusable = async () => {
      const list = await stripe.checkout.sessions.list({
        customer,
        status: "open",
        limit: 100,
      });
      for (const s of list.data) {
        if (s.metadata?.product !== product || !s.url) continue;
        const lines = await stripe.checkout.sessions.listLineItems(s.id, {
          limit: 10,
        });
        if (lines.data.length === 1 && lines.data[0].price?.id === price) return s;
      }
      return undefined;
    };
    const existing = await reusable();
    if (existing) return Response.json({ url: existing.url });

    const metadata = { user_id: user.id, product, ...consentRecord("self") };
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: isPlan ? "subscription" : "payment",
      customer,
      line_items: [{ price, quantity: 1 }],
      locale: "fr",
      // Codes created in /admin are typed on the payment page. They are made for a
      // subscription: on a recharge the same code could be used again and again.
      allow_promotion_codes: isPlan,
      custom_text: checkoutTerms(site),
      metadata,
      ...(isPlan
        ? { subscription_data: { metadata } }
        : { payment_intent_data: { metadata } }),
      success_url: `${site}/app/?paiement=ok#dashboard`,
      cancel_url: `${site}/app/?paiement=annule#dashboard`,
    };
    // The newest session id changes once a session exists, so a key never
    // replays a session that has since been expired; parallel clicks share it.
    const key = `${customer}:${price}:${createHash("sha256")
      .update(JSON.stringify(params))
      .digest("hex")
      .slice(0, 16)}:${recent.data[0]?.id ?? "none"}`;
    let session: Stripe.Checkout.Session | undefined;
    try {
      session = await stripe.checkout.sessions.create(params, {
        idempotencyKey: key,
      });
      if (session.status !== "open")
        session = await stripe.checkout.sessions.create(params, {
          idempotencyKey: `${key}:after:${session.id}`,
        });
    } catch (error) {
      // A parallel request holds the same key: use the session it creates.
      if ((error as { type?: string }).type !== "StripeIdempotencyError")
        throw error;
      for (let i = 0; i < 5 && !session; i++) {
        await new Promise((r) => setTimeout(r, 300));
        session = await reusable();
      }
      if (!session) throw error;
    }
    if (!session.url) throw new Error("session without url");
    if (isPlan) {
      // A parallel request for another plan may have looked before this session
      // existed. Each request looks again now, so the later one always sees the
      // earlier; at worst both give way, and the next click starts clean.
      const live = await stripe.checkout.sessions.list({
        customer,
        status: "open",
        limit: 100,
      });
      if (
        (await expireOtherPlans(live.data)) > 0 &&
        (await stripe.checkout.sessions.retrieve(session.id)).status !== "open"
      )
        return fail(409, "checkout_conflict");
    }
    return Response.json({ url: session.url });
  } catch (error) {
    console.error(
      `checkout: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return fail(502, "payment_unavailable");
  }
}
