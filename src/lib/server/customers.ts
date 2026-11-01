import "server-only";
import { getAdmin } from "./admin";
import { getStripe } from "./stripe";

/** The Stripe customer already linked to this player, if any. */
export async function knownCustomer(userId: string): Promise<string | null> {
  const { data, error } = await getAdmin()
    .from("stripe_customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`stripe_customers read: ${error.code}`);
  return data?.stripe_customer_id ?? null;
}

/**
 * Reuses or creates the player's Stripe customer and links it at once, so a
 * second purchase reuses it before any webhook has arrived.
 */
export async function ensureCustomer(
  userId: string,
  email: string | undefined,
): Promise<string> {
  const known = await knownCustomer(userId);
  if (known) return known;
  const customer = await getStripe().customers.create(
    { ...(email ? { email } : {}), metadata: { user_id: userId } },
    { idempotencyKey: `customer:${userId}:${Math.floor(Date.now() / 60000)}` },
  );
  const { error } = await getAdmin()
    .from("stripe_customers")
    .upsert(
      { user_id: userId, stripe_customer_id: customer.id },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
  if (error) throw new Error(`stripe_customers write: ${error.code}`);
  // A concurrent request may have linked another customer first.
  return (await knownCustomer(userId)) ?? customer.id;
}
