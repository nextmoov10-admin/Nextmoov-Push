// Keys for the integration tests. They create customers, subscriptions and payments in Stripe: that must
// only ever happen in test mode. A file .env.test.local (ignored by git) holds the test keys and is read
// first, so it wins over .env.local. If the Stripe key is still a real one after that, it is taken out of
// this process: the tests that need Stripe then fail at once, and nothing reaches the real account.
import { existsSync } from "node:fs";

export function loadTestEnv() {
  if (existsSync(".env.test.local")) process.loadEnvFile(".env.test.local");
  process.loadEnvFile(".env.local");
  if (/^sk_live_/.test(process.env.STRIPE_SECRET_KEY ?? "")) {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    console.error("Tests : clé Stripe réelle écartée. Mettre STRIPE_SECRET_KEY=sk_test_… et STRIPE_WEBHOOK_SECRET dans .env.test.local pour les tests de paiement.");
  }
}
