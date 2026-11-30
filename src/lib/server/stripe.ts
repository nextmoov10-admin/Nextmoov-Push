import "server-only";
import Stripe from "stripe";

let client: Stripe | undefined;

/** True while the key is a test key: no real money moves. */
export const stripeTestMode = () => !process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_");

/** Server-only Stripe client, on a test key or on the real one. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !/^sk_(test|live)_/.test(key))
    throw new Error("STRIPE_SECRET_KEY must be a Stripe secret key (sk_test_ or sk_live_).");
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
