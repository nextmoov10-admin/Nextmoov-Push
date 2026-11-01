import "server-only";
import Stripe from "stripe";

let client: Stripe | undefined;

/** Server-only Stripe client. Refuses anything but a test-mode key. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key?.startsWith("sk_test_"))
    throw new Error("STRIPE_SECRET_KEY must be a test key (sk_test_).");
  client ??= new Stripe(key);
  return client;
}

const PRICE_TTL_MS = 5 * 60 * 1000;
const priceIds = new Map<string, { id: string; at: number }>();

/** Resolves an active price id from its lookup_key. */
export async function priceIdFor(lookupKey: string): Promise<string> {
  const cached = priceIds.get(lookupKey);
  if (cached && Date.now() - cached.at < PRICE_TTL_MS) return cached.id;
  const { data } = await getStripe().prices.list({
    lookup_keys: [lookupKey],
    active: true,
    limit: 1,
  });
  if (!data[0]) throw new Error(`Stripe price not found: ${lookupKey}`);
  priceIds.set(lookupKey, { id: data[0].id, at: Date.now() });
  return data[0].id;
}
