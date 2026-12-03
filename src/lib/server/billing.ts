import "server-only";
import type { PostgrestError, User } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { isActiveStatus, packs, plans, type PackId, type PlanId } from "@/lib/plans";
import { getAdmin } from "./admin";
import { isAdmin } from "./content";
import { grantChosenContact } from "./path-orders";
import { getStripe } from "./stripe";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENDED_STATUSES = new Set(["canceled", "unpaid", "incomplete_expired"]);
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";
const OVERDUE_MS = 2 * 24 * 60 * 60 * 1000;
// Well under the browser's 8 s read timeout (src/lib/account.ts).
const READ_SYNC_TIMEOUT_MS = 3000;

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

/**
 * What was sold, from the Stripe product (see scripts/stripe-setup.ts). Not from
 * the lookup key: a price change moves it to the new price, while existing
 * subscribers keep renewing on the old one.
 */
function itemIdOf(product: Stripe.Price["product"] | null | undefined) {
  return typeof product === "object" && product && !product.deleted
    ? product.metadata.nextmove_item
    : undefined;
}

function planFor(product: Stripe.Price["product"] | null | undefined) {
  const id = itemIdOf(product);
  return id && Object.hasOwn(plans, id) ? (id as PlanId) : undefined;
}

function packFor(product: Stripe.Price["product"] | null | undefined) {
  const id = itemIdOf(product);
  return id && Object.hasOwn(packs, id) ? packs[id as PackId] : undefined;
}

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
  if (session.mode !== "payment") return;
  // Delayed payment methods complete the session unpaid; the money arrives with
  // checkout.session.async_payment_succeeded, which comes back here.
  if (session.payment_status === "unpaid")
    return void console.info(`stripe webhook: pack awaiting payment (${session.id})`);
  if (session.payment_status !== "paid")
    return refused(
      `pack session completed ${session.payment_status}`,
      session.id,
    );

  const customerId = idOf(session.customer);
  const userId = await resolveUser(session.metadata, customerId);
  if (!userId) return refused("pack without a player", session.id);
  await linkCustomer(userId, customerId);

  const { data: lines } = await getStripe().checkout.sessions.listLineItems(
    session.id,
    { limit: 100, expand: ["data.price.product"] },
  );
  let moves = 0;
  for (const line of lines) {
    const pack = packFor(line.price?.product);
    if (!pack) return refused("pack with an unknown item", session.id);
    moves += pack.moves * (line.quantity ?? 1);
  }
  if (moves === 0) return refused("pack without lines", session.id);

  await credit(userId, moves, "pack", session.id, `Recharge de ${moves} Moovs`);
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
  });
  const line = lines.find((l) => {
    const details = l.parent?.subscription_item_details;
    return details?.subscription === subscriptionId && !details.proration;
  });
  const productId = line?.pricing?.price_details?.product;
  const planId = productId
    ? planFor(await stripe.products.retrieve(productId))
    : undefined;
  if (!planId) return refused("invoice with an unknown item", invoice.id);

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
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId, {
    expand: ["items.data.price.product"],
  });
  const customerId = idOf(subscription.customer);
  if (!customerId) return refused("subscription without customer", subscriptionId);
  const userId = await resolveUser(subscription.metadata, customerId);
  if (!userId) return refused("subscription without a player", subscriptionId);
  await linkCustomer(userId, customerId);

  const item = subscription.items.data[0];
  const plan = planFor(item?.price.product);
  if (!plan && !ENDED_STATUSES.has(subscription.status))
    return refused("subscription with an unknown item", subscriptionId);

  const endsAt = subscription.cancel_at ?? item?.current_period_end;
  const status = await standing(subscription);
  const state = {
    stripe_customer_id: customerId,
    stripe_subscription_id: subscription.id,
    status,
    current_period_end: endsAt ? new Date(endsAt * 1000).toISOString() : null,
    // The customer portal sets cancel_at and leaves cancel_at_period_end false.
    cancel_at_period_end:
      subscription.cancel_at_period_end || subscription.cancel_at !== null,
  };
  const table = getAdmin().from("subscriptions");

  if (plan && isActiveStatus(status)) {
    const { error } = await table.upsert(
      { user_id: userId, plan, ...state },
      { onConflict: "user_id" },
    );
    written(error, "subscriptions write", subscriptionId);
    return;
  }

  // Single conditional statements, so that a concurrent event for a newer
  // subscription cannot be overwritten between a read and a write.
  const { data, error } = await table
    .update(plan ? { plan, ...state } : state)
    .eq("user_id", userId)
    .eq("stripe_subscription_id", subscription.id)
    .select("user_id");
  if (!written(error, "subscriptions write", subscriptionId) || data?.length)
    return;
  // The plan column is required, so an unknown item cannot create a row.
  if (!plan)
    return refused("ended subscription with an unknown item", subscriptionId);
  const inserted = await table.upsert(
    { user_id: userId, plan, ...state },
    { onConflict: "user_id", ignoreDuplicates: true },
  );
  written(inserted.error, "subscriptions write", subscriptionId);
}

/**
 * What the subscription is worth to the app. A renewal that failed leaves the member area
 * open while Stripe tries the card again once; when that second try fails too, the area
 * closes (« unpaid » here, whatever Stripe still calls it). Stripe goes on trying: a payment
 * that finally passes reopens everything by itself.
 */
async function standing(subscription: Stripe.Subscription): Promise<string> {
  if (subscription.status !== "past_due") return subscription.status;
  const invoiceId = idOf(subscription.latest_invoice);
  if (!invoiceId) return subscription.status;
  try {
    const invoice = await getStripe().invoices.retrieve(invoiceId);
    return (invoice.attempt_count ?? 0) >= 2 ? "unpaid" : subscription.status;
  } catch {
    // Stripe did not answer: the benefit of the doubt, until the next event.
    return subscription.status;
  }
}

/** False when Stripe failed or was too slow: the read goes on with what it has. */
async function syncedForRead(subscriptionId: string): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), READ_SYNC_TIMEOUT_MS);
  });
  try {
    await Promise.race([syncSubscription(subscriptionId), timeout]);
    return true;
  } catch (error) {
    const reason =
      error instanceof Error
        ? ((error as { code?: string }).code ?? error.name)
        : "unknown";
    console.error(`subscription read: sync failed, ${reason} (${subscriptionId})`);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The player's subscription row. An end event may never be delivered, so an
 * active row well past its period is checked with Stripe first.
 */
export async function readSubscription(userId: string) {
  const read = () =>
    getAdmin()
      .from("subscriptions")
      .select(
        "plan, status, current_period_end, cancel_at_period_end, stripe_subscription_id",
      )
      .eq("user_id", userId)
      .maybeSingle();
  const stored = await read();
  const row = stored.data;
  const overdue =
    row?.current_period_end &&
    isActiveStatus(row.status) &&
    Date.now() - new Date(row.current_period_end).getTime() > OVERDUE_MS;
  if (!overdue || !(await syncedForRead(row.stripe_subscription_id)))
    return stored;
  const fresh = await read();
  return fresh.error ? stored : fresh;
}

/**
 * A payment given back, by the team or by the bank: every Moov of the account goes with it.
 * What was unlocked stays readable (it was seen), and the subscription is not touched here.
 * Once per refund or dispute. Before the database knows how (migration `clawback`), the
 * event is refused so that Stripe sends it again later.
 */
async function takeBack(customerId: string | null, reference: string, label: string): Promise<void> {
  if (!customerId) return refused("refund without customer", reference);
  const userId = await resolveUser(null, customerId);
  if (!userId) return refused("refund without a player", reference);
  const { data, error } = await getAdmin().rpc("clawback_moves", { p_user: userId, p_reference: reference, p_label: label });
  if (error) throw new Error(`clawback_moves: ${error.code}`);
  if (data) console.log(`stripe webhook: ${data} Moov(s) repris (${reference})`);
}

export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      // A subscription taken on the public path includes the contact chosen there.
      await grantChosenContact(event.data.object);
      return creditPack(event.data.object);
    case "checkout.session.async_payment_failed":
      return; // Nothing was credited; nothing to undo.
    case "invoice.paid":
      return creditPlan(event.data.object);
    case "charge.refunded":
      // Given back in full: a partial gesture of the team leaves the Moovs alone.
      return event.data.object.refunded ? takeBack(idOf(event.data.object.customer), `refund:${event.data.object.id}`, "Remboursement") : undefined;
    case "charge.dispute.created": {
      // The bank took the money back: the charge names the customer, the dispute does not.
      const chargeId = idOf(event.data.object.charge);
      if (!chargeId) return;
      const charge = await getStripe().charges.retrieve(chargeId);
      return takeBack(idOf(charge.customer), `dispute:${event.data.object.id}`, "Paiement contesté");
    }
    case "invoice.payment_failed": {
      // Each failed try may be the one that closes the member area (see `standing`).
      const subscriptionId = idOf(event.data.object.parent?.subscription_details?.subscription);
      return subscriptionId ? syncSubscription(subscriptionId) : undefined;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return syncSubscription(event.data.object.id);
  }
}

/** Whether this account may use the member area: an active subscription, or the team. */
export async function memberAccess(user: User): Promise<boolean> {
  if (isAdmin(user)) return true;
  const { data, error } = await readSubscription(user.id);
  if (error) throw new Error(`subscriptions read: ${error.code}`);
  return Boolean(data && isActiveStatus(data.status));
}
