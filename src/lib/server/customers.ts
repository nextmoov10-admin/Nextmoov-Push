import "server-only";
import { getAdmin } from "./admin";
import { getStripe } from "./stripe";

/** The Stripe customer id linked to this player, if any (it may no longer exist in Stripe). */
export async function knownCustomer(userId: string): Promise<string | null> {
  const { data, error } = await getAdmin()
    .from("stripe_customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`stripe_customers read: ${error.code}`);
  return data?.stripe_customer_id ?? null;
}

/** True when Stripe no longer has this customer (deleted, or unknown). */
export async function customerIsGone(customerId: string): Promise<boolean> {
  try {
    const customer = await getStripe().customers.retrieve(customerId);
    return customer.deleted === true;
  } catch (error) {
    if ((error as { code?: string }).code === "resource_missing") return true;
    throw error;
  }
}

/** Unlinks a customer Stripe no longer has; only that exact link is removed. */
export async function forgetCustomer(userId: string, customerId: string) {
  const { error } = await getAdmin()
    .from("stripe_customers")
    .delete()
    .eq("user_id", userId)
    .eq("stripe_customer_id", customerId);
  if (error) throw new Error(`stripe_customers delete: ${error.code}`);
}

/**
 * Reuses or creates the player's Stripe customer and links it at once, so a
 * second purchase reuses it before any webhook has arrived. A linked customer
 * deleted in Stripe is replaced and relinked.
 */
export async function ensureCustomer(
  userId: string,
  email: string | undefined,
): Promise<string> {
  const known = await knownCustomer(userId);
  if (known && !(await customerIsGone(known))) return known;

  // Parallel requests share the key and so the customer; a replaced customer
  // gets its own key, the minute only separates a player's first customers.
  const key = known
    ? `customer:${userId}:replaces:${known}`
    : `customer:${userId}:${Math.floor(Date.now() / 60000)}`;
  const customer = await getStripe().customers.create(
    { ...(email ? { email } : {}), metadata: { user_id: userId } },
    { idempotencyKey: key },
  );
  const table = getAdmin().from("stripe_customers");
  const { error } = known
    ? await table
        .update({ stripe_customer_id: customer.id })
        .eq("user_id", userId)
        .eq("stripe_customer_id", known)
    : await table.upsert(
        { user_id: userId, stripe_customer_id: customer.id },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
  if (error) throw new Error(`stripe_customers write: ${error.code}`);
  // A concurrent request may have linked first.
  return (await knownCustomer(userId)) ?? customer.id;
}
