import { isActiveStatus, packs, plans, type PackId, type PlanId } from "@/lib/plans";
import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";
import { ensureCustomer } from "@/lib/server/customers";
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

    const lookupKey = isPlan
      ? plans[product as PlanId].lookupKey
      : packs[product as PackId].lookupKey;
    const [customer, price] = await Promise.all([
      ensureCustomer(user.id, user.email),
      priceIdFor(lookupKey),
    ]);
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    // No payment_method_types: this Stripe API version refuses it. Payment
    // methods come from the account's configuration (see task report).
    const metadata = { user_id: user.id };
    const session = await getStripe().checkout.sessions.create(
      {
        mode: isPlan ? "subscription" : "payment",
        customer,
        line_items: [{ price, quantity: 1 }],
        locale: "fr",
        metadata,
        ...(isPlan
          ? { subscription_data: { metadata } }
          : { payment_intent_data: { metadata } }),
        success_url: `${site}/?paiement=ok#dashboard`,
        cancel_url: `${site}/?paiement=annule#dashboard`,
      },
      {
        idempotencyKey: `${user.id}:${product}:${Math.floor(Date.now() / 60000)}`,
      },
    );
    if (!session.url) throw new Error("session without url");
    return Response.json({ url: session.url });
  } catch (error) {
    console.error(
      `checkout: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return fail(502, "payment_unavailable");
  }
}
