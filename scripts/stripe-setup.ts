// Idempotent Stripe setup, in test or in live mode: products, prices, portal, webhook.
// It follows the key in .env.local, and says which mode it works in.
// Run: node --import tsx scripts/stripe-setup.ts
// Must not import modules that use "server-only".
import { accessSync, appendFileSync, constants, readFileSync, writeFileSync } from "node:fs";
import Stripe from "stripe";
import { packs, plans } from "../src/lib/plans";

const ENV_FILE = ".env.local";
const SITE = "https://nextmoov.fr";
// trailingSlash: true answers 308 without the slash, and Stripe does not follow redirects.
const WEBHOOK_URL = `${SITE}/api/stripe/webhook/`;
const OLD_WEBHOOK_URLS = [
  `${SITE}/api/stripe/webhook`,
  "https://nextmove.82-29-170-102.sslip.io/api/stripe/webhook/",
];
const EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  // A failed renewal: after the first retry the member area closes (src/lib/server/billing.ts).
  "invoice.payment_failed",
  // Money given back, by the team or by the bank: the Moves go back too.
  "charge.refunded",
  "charge.dispute.created",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
];

try {
  accessSync(ENV_FILE, constants.R_OK | constants.W_OK);
} catch {
  console.error(`${ENV_FILE} missing or not readable/writable. Abort before touching Stripe.`);
  process.exit(1);
}
process.loadEnvFile(ENV_FILE);
const key = process.env.STRIPE_SECRET_KEY;
if (!key || !/^sk_(test|live)_/.test(key)) {
  console.error("STRIPE_SECRET_KEY absente ou invalide (sk_test_ ou sk_live_ attendu). Arrêt.");
  process.exit(1);
}
console.log(key.startsWith("sk_live_") ? "Mode RÉEL : vrais paiements." : "Mode test.");
const stripe = new Stripe(key);

function hasEnv(name: string) {
  return new RegExp(`^${name}=.+`, "m").test(readFileSync(ENV_FILE, "utf8"));
}
function setEnv(name: string, value: string) {
  const text = readFileSync(ENV_FILE, "utf8");
  if (new RegExp(`^${name}=`, "m").test(text)) {
    const next = text.replace(new RegExp(`^${name}=.*$`, "m"), () => `${name}=${value}`);
    writeFileSync(ENV_FILE, next);
  } else {
    appendFileSync(ENV_FILE, `${text.endsWith("\n") ? "" : "\n"}${name}=${value}\n`);
  }
}

type Item = {
  id: string; // Written to the product's metadata.nextmove_item, read by the webhook.
  lookupKey: string;
  name: string;
  priceCents: number;
  recurring: boolean;
};
const items: Item[] = [
  ...Object.entries(plans).map(([id, p]) => ({
    id,
    lookupKey: p.lookupKey,
    name: `NextMoov ${p.name}`,
    priceCents: p.priceCents,
    recurring: true,
  })),
  ...Object.entries(packs).map(([id, p]) => ({
    id,
    lookupKey: p.lookupKey,
    name: `NextMoov Recharge ${p.moves} Moovs`,
    priceCents: p.priceCents,
    recurring: false,
  })),
];

async function ensureProductItem(productId: string, item: Item) {
  const product = await stripe.products.retrieve(productId);
  // The name is shown on the Checkout page: it must match what gets credited.
  if (product.metadata.nextmove_item === item.id && product.name === item.name) return;
  await stripe.products.update(productId, {
    name: item.name,
    metadata: { nextmove_item: item.id },
  });
  console.log(`~ produit ${item.lookupKey} : ${item.name}`);
}

async function ensurePrice(item: Item) {
  const found = await stripe.prices.list({
    lookup_keys: [item.lookupKey],
    active: true,
    limit: 1,
  });
  const existing = found.data[0];
  if (existing) {
    const productId =
      typeof existing.product === "string" ? existing.product : existing.product.id;
    await ensureProductItem(productId, item);
    if (existing.unit_amount !== item.priceCents) {
      // Price drift: new price on the same product takes the lookup key, old one is archived.
      const next = await stripe.prices.create({
        product: productId,
        currency: "eur",
        unit_amount: item.priceCents,
        lookup_key: item.lookupKey,
        transfer_lookup_key: true,
        ...(item.recurring ? { recurring: { interval: "month" as const } } : {}),
      });
      await stripe.prices.update(existing.id, { active: false });
      console.log(`~ prix ${item.lookupKey} remplacé`);
      return next;
    }
    console.log(`= prix ${item.lookupKey}`);
    return existing;
  }
  const product = await stripe.products.create({
    name: item.name,
    metadata: { lookup_key: item.lookupKey, nextmove_item: item.id },
  });
  const price = await stripe.prices.create({
    product: product.id,
    currency: "eur",
    unit_amount: item.priceCents,
    lookup_key: item.lookupKey,
    ...(item.recurring ? { recurring: { interval: "month" as const } } : {}),
  });
  console.log(`+ produit et prix ${item.lookupKey}`);
  return price;
}

async function ensurePortal(planPrices: Stripe.Price[]) {
  const features: Stripe.BillingPortal.ConfigurationCreateParams.Features = {
    customer_update: { enabled: true, allowed_updates: ["email", "name", "address"] },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: "at_period_end", proration_behavior: "none" },
    subscription_update: {
      enabled: true,
      default_allowed_updates: ["price"],
      proration_behavior: "always_invoice",
      schedule_at_period_end: { conditions: [{ type: "decreasing_item_amount" }] },
      products: planPrices.map((p) => ({
        product: typeof p.product === "string" ? p.product : p.product.id,
        prices: [p.id],
      })),
    },
  };
  const list = await stripe.billingPortal.configurations.list({ limit: 100 });
  const mine = list.data.find((c) => c.metadata?.app === "nextmove");
  if (mine) {
    await stripe.billingPortal.configurations.update(mine.id, { features, default_return_url: SITE + "/" });
    console.log("= portail (mis à jour)");
  } else {
    await stripe.billingPortal.configurations.create({
      features,
      default_return_url: SITE + "/",
      metadata: { app: "nextmove" },
      business_profile: { headline: "NextMoov" },
    });
    console.log("+ portail");
  }
}

async function ensureWebhook() {
  const list = await stripe.webhookEndpoints.list({ limit: 100 });
  const same = list.data.filter(
    (w) => w.url === WEBHOOK_URL || OLD_WEBHOOK_URLS.includes(w.url),
  );
  if (same.length === 1 && hasEnv("STRIPE_WEBHOOK_SECRET")) {
    // Same endpoint and secret; only the address, the enabled events and a
    // disabled state may change.
    const have = new Set(same[0].enabled_events);
    const eventsOk = EVENTS.every((e) => have.has(e)) && have.size === EVENTS.length;
    if (eventsOk && same[0].url === WEBHOOK_URL && same[0].status === "enabled") {
      console.log("= webhook");
    } else {
      await stripe.webhookEndpoints.update(same[0].id, {
        url: WEBHOOK_URL,
        enabled_events: EVENTS,
        disabled: false,
      });
      console.log("~ webhook (adresse, événements ou activation mis à jour, secret conservé)");
    }
    return;
  }
  for (const w of same) await stripe.webhookEndpoints.del(w.id);
  const created = await stripe.webhookEndpoints.create({
    url: WEBHOOK_URL,
    enabled_events: EVENTS,
    description: "NextMoov",
  });
  if (!created.secret) throw new Error("Secret de webhook absent de la réponse.");
  setEnv("STRIPE_WEBHOOK_SECRET", created.secret);
  console.log("+ webhook (secret écrit dans .env.local)");
}

async function main() {
  const prices: Stripe.Price[] = [];
  for (const item of items) prices.push(await ensurePrice(item));
  await ensurePortal(prices.filter((p) => p.recurring));
  await ensureWebhook();
  setEnv("NEXT_PUBLIC_SITE_URL", SITE);
  console.log("ok");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
