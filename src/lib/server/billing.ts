import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { isActiveStatus, packs, plans, type PlanId } from "@/lib/plans";
import { getAdmin } from "./admin";
import { getStripe } from "./stripe";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";

const refused = (what: string, stripeId: string) =>
  console.error(`stripe webhook: ${what} (${stripeId})`);

/**
 * Technical errors throw so that Stripe retries. A retry cannot fix data the
 * database refuses (account deleted, customer linked to someone else): these
 * are logged and reported as not written.
 */
function written(
  error: PostgrestError | null,
  what: string,
  stripeId: string,
): boolean {
  if (!error) return true;
  if (error.code === FOREIGN_KEY_VIOLATION || error.code === UNIQUE_VIOLATION) {
    refused(`${what} refused, code ${error.code}`, stripeId);
    return false;
  }
  throw new Error(`${what} (${stripeId}): ${error.code} ${error.message}`);
}

const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : (value?.id ?? null);

const planFor = (lookupKey: string | null | undefined) =>
  (Object.keys(plans) as PlanId[]).find((p) => plans[p].lookupKey === lookupKey);

const packFor = (lookupKey: string | null | undefined) =>
  Object.values(packs).find((p) => p.lookupKey === lookupKey);

/** metadata.user_id, set by our Checkout route, else the customer's known player. */
async function resolveUser(
  metadata: Stripe.Metadata | null,
  customerId: string | null,
): Promise<string | null> {
  const fromMetadata = metadata?.user_id;
  if (fromMetadata && UUID.test(fromMetadata)) return fromMetadata;
  if (!customerId) return null;
  const { data, error } = await getAdmin()
    .from("stripe_customers")
    .select("user_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (error)
    throw new Error(`stripe_customers read: ${error.code} ${error.message}`);
  return data?.user_id ?? null;
}

async function linkCustomer(userId: string, customerId: string | null) {
  if (!customerId) return;
  const { error } = await getAdmin()
    .from("stripe_customers")
    .upsert(
      { user_id: userId, stripe_customer_id: customerId },
      { onConflict: "user_id" },
    );
  written(error, "stripe_customers write", customerId);
}

async function credit(
  userId: string,
  amount: number,
  kind: "plan_allowance" | "pack",
  reference: string,
  label: string,
) {
  const { error } = await getAdmin().rpc("credit_moves", {
    p_user: userId,
    p_amount: amount,
    p_kind: kind,
    p_reference: reference,
    p_label: label,
  });
  written(error, "credit_moves", reference);
}

async function creditPack(session: Stripe.Checkout.Session) {
  if (session.mode !== "payment" || session.payment_status !== "paid") return;

  const customerId = idOf(session.customer);
  const userId = await resolveUser(session.metadata, customerId);
  if (!userId) return refused("pack without a player", session.id);
  await linkCustomer(userId, customerId);

  const { data: lines } = await getStripe().checkout.sessions.listLineItems(
    session.id,
    { limit: 100 },
  );
  let moves = 0;
  for (const line of lines) {
    const pack = packFor(line.price?.lookup_key);
    if (!pack) return refused("pack with an unknown price", session.id);
    moves += pack.moves * (line.quantity ?? 1);
  }
  if (moves === 0) return refused("pack without lines", session.id);

  await credit(userId, moves, "pack", session.id, `Recharge de ${moves} Moves`);
}

async function creditPlan(invoice: Stripe.Invoice) {
  const reason = invoice.billing_reason;
  if (reason !== "subscription_create" && reason !== "subscription_cycle") return;

  const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription);
  if (!subscriptionId) return refused("invoice without subscription", invoice.id);

  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const customerId = idOf(subscription.customer);
  const userId = await resolveUser(subscription.metadata, customerId);
  if (!userId) return refused("invoice without a player", invoice.id);
  await linkCustomer(userId, customerId);

  // The plan paid for, not the current one, and never a proration line.
  const { data: lines } = await stripe.invoices.listLineItems(invoice.id, {
    limit: 100,
    expand: ["data.pricing.price_details.price"],
  });
  const line = lines.find((l) => {
    const details = l.parent?.subscription_item_details;
    return details?.subscription === subscriptionId && !details.proration;
  });
  const price = line?.pricing?.price_details?.price;
  const planId = planFor(typeof price === "object" ? price.lookup_key : null);
  if (!planId) return refused("invoice with an unknown price", invoice.id);

  const plan = plans[planId];
  await credit(
    userId,
    plan.moves,
    "plan_allowance",
    invoice.id,
    `Offre ${plan.name}`,
  );
}

/**
 * Stores what Stripe says now, whatever event triggered it, so event order does
 * not matter. A subscription that has ended can only update its own row, never
 * replace another subscription of the same player.
 */
export async function syncSubscription(subscriptionId: string): Promise<void> {
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  const customerId = idOf(subscription.customer);
  if (!customerId) return refused("subscription without customer", subscriptionId);
  const userId = await resolveUser(subscription.metadata, customerId);
  if (!userId) return refused("subscription without a player", subscriptionId);
  await linkCustomer(userId, customerId);

  const item = subscription.items.data[0];
  const plan = planFor(item?.price.lookup_key);
  if (!plan) return refused("subscription with an unknown price", subscriptionId);

  const row = {
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: subscription.id,
    plan,
    status: subscription.status,
    current_period_end: new Date(item.current_period_end * 1000).toISOString(),
    cancel_at_period_end: subscription.cancel_at_period_end,
  };
  const table = getAdmin().from("subscriptions");

  if (isActiveStatus(subscription.status)) {
    const { error } = await table.upsert(row, { onConflict: "user_id" });
    written(error, "subscriptions write", subscriptionId);
    return;
  }

  // Single conditional statements, so that a concurrent event for a newer
  // subscription cannot be overwritten between a read and a write.
  const { data, error } = await table
    .update(row)
    .eq("user_id", userId)
    .eq("stripe_subscription_id", subscription.id)
    .select("user_id");
  if (!written(error, "subscriptions write", subscriptionId) || data?.length)
    return;
  const inserted = await table.upsert(row, {
    onConflict: "user_id",
    ignoreDuplicates: true,
  });
  written(inserted.error, "subscriptions write", subscriptionId);
}

export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
      return creditPack(event.data.object);
    case "invoice.paid":
      return creditPlan(event.data.object);
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return syncSubscription(event.data.object.id);
  }
}
