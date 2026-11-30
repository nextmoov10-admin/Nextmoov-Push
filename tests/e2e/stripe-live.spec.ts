import { openProfile } from "./fixtures";
// Real journey on the deployed preview, Stripe test mode, real webhook deliveries.
// Excluded from the default suite. Run: npm run test:live
// Logs counts and amounts only: no address, no key.
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import Stripe from "stripe";
import { contacts } from "../../src/lib/catalogue";

process.loadEnvFile(".env.local");
const stripeKey = process.env.STRIPE_SECRET_KEY ?? "";
if (!stripeKey.startsWith("sk_test_")) throw new Error("Stripe test key required.");
const stripe = new Stripe(stripeKey);
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const EMAIL_PREFIX = "nextmove-live-";
const LISTENED = [
  "checkout.session.completed",
  "invoice.paid",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;
const SHOTS = process.env.LIVE_SHOTS ?? "test-results/live-shots";
mkdirSync(SHOTS, { recursive: true });
const contact = contacts.find((c) => c.cost > 0);
if (!contact) throw new Error("No paid contact.");

const report = (info: TestInfo, step: string, facts: object) =>
  console.log(`[live ${info.project.name}] ${step} ${JSON.stringify(facts)}`);

async function shot(page: Page, info: TestInfo, name: string) {
  await page.screenshot({
    path: path.join(SHOTS, `${info.project.name}-${name}.png`),
    fullPage: false,
  });
}

/** Polls until `read` returns a value accepted by `done`, or fails with the last value. */
async function until<T>(
  what: string,
  read: () => Promise<T>,
  done: (value: T) => boolean,
  timeoutMs = 90_000,
): Promise<T> {
  const start = Date.now();
  let last = await read();
  while (!done(last)) {
    if (Date.now() - start > timeoutMs)
      throw new Error(`${what}: not reached, last value ${JSON.stringify(last)}`);
    await new Promise((r) => setTimeout(r, 1500));
    last = await read();
  }
  return last;
}

async function newPlayer() {
  const email = `${EMAIL_PREFIX}${randomUUID().slice(0, 12)}@example.com`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser: ${error?.code}`);
  return { id: data.user.id, email, password };
}

async function signIn(page: Page, player: { email: string; password: string }) {
  await page.goto("/connexion/");
  await page.getByRole("button", { name: "Se connecter", exact: true }).first().click();
  await page.locator("#auth-email").fill(player.email);
  await page.locator("#auth-password").fill(player.password);
  await page.locator('.auth-form button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/app/");
  await expect(page.getByRole("button", { name: "Mon compte", exact: true })).toBeVisible();
}

const wallet = (page: Page) => page.getByRole("button", { name: /^Portefeuille/ });

async function expectBalance(page: Page, moves: number) {
  await expect(wallet(page)).toHaveAccessibleName(`Portefeuille : ${moves} Moves`, {
    timeout: 60_000,
  });
}

const portalItem = (page: Page, name: string) =>
  page.locator(`[data-test="${name}"], [data-testid="${name}"]`);

/** Fills the hosted Stripe Checkout page with a test card and pays. */
async function payOnStripe(page: Page, info: TestInfo, step: string) {
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 });
  const number = page.locator("#cardNumber");
  // Stripe's accordion button has no box of its own and covers the label: forced click.
  const card = page.locator("#payment-method-label-card");
  await card.or(number).first().waitFor({ timeout: 30_000 });
  if (!(await number.isVisible())) await card.click({ force: true });
  await number.fill("4242 4242 4242 4242");
  await page.locator("#cardExpiry").fill("12 / 34");
  await page.locator("#cardCvc").fill("123");
  await page.locator("#billingName").fill("Test NextMoov");
  const postal = page.locator("#billingPostalCode");
  if (await postal.isVisible()) await postal.fill("75001");
  const remember = page.locator("#enableStripePass");
  if ((await remember.count()) && (await remember.isChecked()))
    await remember.uncheck({ force: true });
  await shot(page, info, `${step}-stripe-checkout`);
  await page.locator('[data-testid="hosted-payment-submit-button"]').click();
  await page.waitForURL((url) => url.hostname === "nextmoov.fr", {
    timeout: 90_000,
  });
}

const ledgerOf = async (userId: string) => {
  const { data, error } = await admin
    .from("moves_ledger")
    .select("amount, kind, reference")
    .eq("user_id", userId);
  if (error) throw new Error(`ledger: ${error.code}`);
  return data;
};
const subscriptionOf = async (userId: string) => {
  const { data, error } = await admin
    .from("subscriptions")
    .select("plan, status, cancel_at_period_end, current_period_end, stripe_subscription_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`subscription: ${error.code}`);
  return data;
};
const customerOf = async (userId: string) => {
  const { data, error } = await admin
    .from("stripe_customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`customer: ${error.code}`);
  return data?.stripe_customer_id ?? null;
};

/** Stripe's own view of delivery: pending_webhooks reaches 0 on a 2xx only. */
async function deliveries(customerId: string, since: number) {
  const seen: Stripe.Event[] = [];
  for await (const event of stripe.events.list({
    created: { gte: since },
    limit: 100,
  })) {
    const object = event.data.object as { id?: string; customer?: unknown };
    if (object.customer === customerId || object.id === customerId) seen.push(event);
  }
  return seen;
}

async function expectAllDelivered(info: TestInfo, customerId: string, since: number) {
  const pendingFor = async () => {
    const events = await deliveries(customerId, since);
    // Other event types are not sent to the endpoint: their 0 proves nothing.
    const listened = events.filter((e) => (LISTENED as readonly string[]).includes(e.type));
    return {
      events: listened.length,
      pending: listened.filter((e) => e.pending_webhooks > 0).map((e) => e.type),
    };
  };
  const result = await until("webhook deliveries", pendingFor, (r) => r.pending.length === 0);
  report(info, "deliveries", result);
  expect(result.events).toBeGreaterThan(0);
}

async function removeCustomer(customerId: string | null) {
  if (customerId) await stripe.customers.del(customerId).catch(() => {});
}

test.afterAll(async () => {
  // Second net behind each test's finally: anything left by an interrupted run.
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const users = (data?.users ?? []).filter((u) => u.email?.startsWith(EMAIL_PREFIX));
  for (const user of users) {
    await removeCustomer(await customerOf(user.id));
    await admin.auth.admin.deleteUser(user.id);
  }
  for await (const customer of stripe.customers.list({ limit: 100 }))
    if (customer.email?.startsWith(EMAIL_PREFIX)) await removeCustomer(customer.id);
  for await (const clock of stripe.testHelpers.testClocks.list({ limit: 100 }))
    if (clock.name?.startsWith(EMAIL_PREFIX))
      await stripe.testHelpers.testClocks.del(clock.id).catch(() => {});
});

test("Premium, pack, contact, guide, cancellation", async ({ page }, info) => {
  const since = Math.floor(Date.now() / 1000) - 5;
  const player = await newPlayer();
  try {
    await signIn(page, player);
    await expectBalance(page, 0);

    // The 308 of trailingSlash: a browser POST must keep its method, body and token.
    const redirects = await page.evaluate(async () => {
      const key = Object.keys(localStorage).find((k) => k.endsWith("-auth-token"));
      const token = JSON.parse(localStorage.getItem(key ?? "") ?? "{}").access_token;
      const post = async (url: string, body: object) => {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
        return { url, status: res.status, redirected: res.redirected };
      };
      return Promise.all([
        post("/api/checkout", { product: "nothing" }),
        post("/api/spend", { type: "contact", id: "nothing" }),
        post("/api/portal", {}),
      ]);
    });
    report(info, "fetch through 308", redirects);
    expect(redirects.map((r) => r.status)).toEqual([400, 400, 404]);
    expect(redirects.every((r) => r.redirected)).toBe(true);

    // Premium through the real offer window and the hosted page.
    {
      const door = page.getByRole("button", { name: /^(Découvrir les offres|Mon abonnement)$/ });
      if (!(await door.first().isVisible()))
        await openProfile(page);
      await door.first().click();
    }
    await page.getByRole("button", { name: "Choisir Premium" }).click();
    await payOnStripe(page, info, "01-premium");
    await expect(page.locator(".billing-notice")).toContainText("Paiement confirmé", {
      timeout: 60_000,
    });
    await expectBalance(page, 45);
    await shot(page, info, "02-premium-confirmed");

    // Pack of 10.
    await wallet(page).click();
    await page.getByRole("button", { name: /^Acheter 10 Moves/ }).click();
    await payOnStripe(page, info, "03-pack");
    await expect(page.locator(".billing-notice")).toContainText("Paiement confirmé", {
      timeout: 60_000,
    });
    await expectBalance(page, 55);
    await shot(page, info, "04-pack-confirmed");

    // Contact: debit and coordinates.
    await page.goto(`/app/#network/${contact.clubId}`);
    await expectBalance(page, 55);
    await page.locator(".connection-card", { hasText: contact.role }).first().getByRole("button", { name: "Débloquer", exact: true }).click();
    await page.locator(".contact-detail").getByRole("button", { name: "Débloquer" }).click();
    await page.locator(".spend-confirm").getByRole("button", { name: "Débloquer" }).click();
    await expect(page.locator(".contact-unlocked .contact-coordinate")).toBeVisible();
    await expectBalance(page, 55 - contact.cost);
    await shot(page, info, "05-contact-unlocked");

    // Guide: the text comes from the server for a Premium player.
    const readGuide = async () => {
      await page.goto("/app/#guides");
      await page.reload();
      await expectBalance(page, 55 - contact.cost);
      await page.locator(".guide-card").first().click();
      await expect(page.locator(".paragraph-number").first()).toBeVisible();
    };
    await readGuide();
    await shot(page, info, "06-guide-open");
    await page.reload();

    // Cancellation in the real portal.
    await wallet(page).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Gérer mon abonnement" })
      .click();
    await page.waitForURL(/billing\.stripe\.com/, { timeout: 30_000 });
    await portalItem(page, "cancel-subscription").click();
    await portalItem(page, "confirm").click();
    await expect(portalItem(page, "confirm")).toHaveCount(0, { timeout: 30_000 });
    await shot(page, info, "07-portal-cancelled");
    await portalItem(page, "return-to-business-link").first().click();
    await page.waitForURL((url) => url.hostname === "nextmoov.fr", { timeout: 30_000 });

    // The portal schedules the end with cancel_at; cancel_at_period_end stays false.
    const scheduled = await until(
      "cancellation at Stripe",
      async () => {
        const id = (await subscriptionOf(player.id))?.stripe_subscription_id;
        return stripe.subscriptions.retrieve(id!);
      },
      (s) => s.cancel_at !== null || s.cancel_at_period_end,
    );
    const sub = await until(
      "cancellation synced",
      () => subscriptionOf(player.id),
      (s) => s?.cancel_at_period_end === true,
      20_000,
    ).catch(() => subscriptionOf(player.id));
    expect(sub?.cancel_at_period_end, "journal: end of period recorded").toBe(true);
    // The window opened by the return link must show the end date, on a fresh read.
    await page.goto("/app/#dashboard");
    await page.reload();
    await wallet(page).click();
    const status = page.getByRole("dialog").locator(".nm-sub");
    await expect(status).toContainText("Premium");
    const endDate = new Intl.DateTimeFormat("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Paris",
    }).format(new Date(sub!.current_period_end!));
    await expect(status, "the player sees the end date").toContainText(`Fin le ${endDate}`, {
      timeout: 5000,
    });
    report(info, "after cancellation", {
      stripeCancelAtPeriodEnd: scheduled.cancel_at_period_end,
      stripeCancelAtEqualsPeriodEnd:
        scheduled.cancel_at === scheduled.items.data[0].current_period_end,
      supabaseCancelAtPeriodEnd: sub?.cancel_at_period_end,
      uiLine: await status.locator("p").innerText(),
    });
    await shot(page, info, "08-end-date");
    await readGuide();
    await shot(page, info, "09-guide-still-open");

    // Journal and Stripe must agree.
    const customerId = await customerOf(player.id);
    expect(customerId).toBeTruthy();
    const stripeSub = await stripe.subscriptions.retrieve(sub!.stripe_subscription_id, {
      expand: ["items.data.price"],
    });
    expect(stripeSub.status).toBe("active");
    expect(stripeSub.cancel_at).toBe(stripeSub.items.data[0].current_period_end);
    expect(sub!.status).toBe("active");
    expect(new Date(sub!.current_period_end!).getTime()).toBe(
      stripeSub.items.data[0].current_period_end * 1000,
    );
    expect(stripeSub.items.data[0].price.lookup_key).toBe("nextmove_premium_monthly");

    const invoices = await stripe.invoices.list({ customer: customerId!, limit: 10 });
    const sessions = await stripe.checkout.sessions.list({ customer: customerId!, limit: 10 });
    const packSession = sessions.data.find((s) => s.mode === "payment");
    const ledger = await ledgerOf(player.id);
    const by = (kind: string) => ledger.filter((l) => l.kind === kind);
    expect(invoices.data).toHaveLength(1);
    expect(invoices.data[0].amount_paid).toBe(2999);
    expect(packSession?.amount_total).toBe(1000);
    expect(packSession?.payment_status).toBe("paid");
    expect(by("plan_allowance")).toEqual([
      expect.objectContaining({ amount: 45, reference: invoices.data[0].id }),
    ]);
    expect(by("pack")).toEqual([
      expect.objectContaining({ amount: 10, reference: packSession?.id }),
    ]);
    expect(by("contact").map((l) => l.amount)).toEqual([-contact.cost]);
    const { data: purchases } = await admin
      .from("purchases")
      .select("item_type, item_id, moves")
      .eq("user_id", player.id);
    expect(purchases).toEqual([
      { item_type: "contact", item_id: contact.id, moves: contact.cost },
    ]);
    report(info, "journal vs stripe", {
      ledger: ledger.map((l) => [l.kind, l.amount]),
      balance: ledger.reduce((sum, l) => sum + l.amount, 0),
      invoicePaidCents: invoices.data[0].amount_paid,
      packPaidCents: packSession?.amount_total,
      subscription: stripeSub.status,
      stripeEndsAtPeriodEnd: stripeSub.cancel_at === stripeSub.items.data[0].current_period_end,
    });
    await expectAllDelivered(info, customerId!, since);
  } finally {
    await removeCustomer(await customerOf(player.id));
    await admin.auth.admin.deleteUser(player.id);
  }
});

async function advance(clockId: string, to: number) {
  await stripe.testHelpers.testClocks.advance(clockId, { frozen_time: to });
  await until(
    "clock ready",
    () => stripe.testHelpers.testClocks.retrieve(clockId).then((c) => c.status),
    (s) => s === "ready",
    240_000,
  );
}

test("A refused renewal keeps the rights and invites to change card", async ({
  page,
}, info) => {
  const since = Math.floor(Date.now() / 1000) - 5;
  const player = await newPlayer();
  const clock = await stripe.testHelpers.testClocks.create({
    frozen_time: Math.floor(Date.now() / 1000),
    name: `${EMAIL_PREFIX}${randomUUID().slice(0, 8)}`,
  });
  try {
    const customer = await stripe.customers.create({
      email: player.email,
      test_clock: clock.id,
      payment_method: "pm_card_visa",
      invoice_settings: { default_payment_method: "pm_card_visa" },
    });
    const link = await admin
      .from("stripe_customers")
      .insert({ user_id: player.id, stripe_customer_id: customer.id });
    if (link.error) throw new Error(`link: ${link.error.code}`);

    const prices = await stripe.prices.list({
      lookup_keys: ["nextmove_medium_monthly"],
      active: true,
      limit: 1,
    });
    const created = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: prices.data[0].id }],
      metadata: { user_id: player.id, product: "medium" },
    });
    expect(created.status).toBe("active");
    await until("subscription synced", () => subscriptionOf(player.id), (s) => s?.status === "active");
    await until("allowance credited", () => ledgerOf(player.id), (l) => l.length === 1);

    // Same behaviour as 4000 0000 0000 0341: attaches, then every charge is declined.
    const failing = await stripe.paymentMethods.attach("pm_card_chargeCustomerFail", {
      customer: customer.id,
    });
    await stripe.customers.update(customer.id, {
      invoice_settings: { default_payment_method: failing.id },
    });

    await signIn(page, player);
    await expectBalance(page, 20);
    await expect(page.locator(".billing-notice")).toHaveCount(0);

    // Past the renewal and the hour Stripe waits before finalizing the invoice.
    const periodEnd = created.items.data[0].current_period_end;
    await advance(clock.id, periodEnd + 2 * 3600);
    const late = await until(
      "past_due at Stripe",
      () => stripe.subscriptions.retrieve(created.id).then((s) => s.status),
      (s) => s !== "active",
    );
    expect(late).toBe("past_due");
    await until("past_due synced", () => subscriptionOf(player.id), (s) => s?.status === "past_due");

    await page.goto("/app/#guides");
    await page.reload();
    const notice = page.locator(".billing-notice");
    await expect(notice).toContainText("Paiement refusé. Change de carte");
    await expectBalance(page, 20);
    await shot(page, info, "10-past-due-notice");
    await page.locator(".guide-card").first().click();
    await expect(page.locator(".paragraph-number").first()).toBeVisible();
    await shot(page, info, "11-past-due-guide");
    await page.reload();
    await notice.getByRole("button", { name: "Changer de carte" }).click();
    await page.waitForURL(/billing\.stripe\.com/, { timeout: 30_000 });
    await shot(page, info, "12-past-due-portal");

    const failed = (await stripe.invoices.list({ customer: customer.id, status: "open", limit: 1 })).data[0];
    const ledger = await ledgerOf(player.id);
    expect(ledger.map((l) => l.amount)).toEqual([20]);
    report(info, "past_due", {
      stripe: late,
      supabase: (await subscriptionOf(player.id))?.status,
      invoiceDueCents: failed?.amount_due,
      attempts: failed?.attempt_count,
      nextAttempt: Boolean(failed?.next_payment_attempt),
      ledger: ledger.map((l) => [l.kind, l.amount]),
    });
    await expectAllDelivered(info, customer.id, since);

    // Step 5, measured once: what this account does at the end of the retries.
    if (info.project.name === "desktop" && failed) {
      const timeline: object[] = [];
      let time = periodEnd + 2 * 3600;
      const limit = periodEnd + 28 * 86_400;
      let invoice = failed;
      let status: string = late;
      while (time < limit && status === "past_due" && invoice.next_payment_attempt) {
        time = Math.min(limit, invoice.next_payment_attempt + 3600);
        await advance(clock.id, time);
        status = await until(
          "subscription read",
          () => stripe.subscriptions.retrieve(created.id).then((s) => s.status),
          () => true,
        );
        invoice = await stripe.invoices.retrieve(failed.id);
        timeline.push({
          day: Math.round((time - periodEnd) / 86_400),
          status,
          attempts: invoice.attempt_count,
          nextAttempt: Boolean(invoice.next_payment_attempt),
          invoice: invoice.status,
        });
      }
      const synced = await until(
        "final status synced",
        () => subscriptionOf(player.id),
        (s) => s?.status === status,
      );
      report(info, "end of retries", { timeline, final: status, supabase: synced?.status });
      if (status === "canceled") {
        await page.goto("/app/#guides");
        await page.reload();
        await page.locator(".guide-card").first().click();
        await expect(page.locator(".guide-lock")).toBeVisible();
        await shot(page, info, "13-after-final-failure");
      }
      await expectAllDelivered(info, customer.id, since);
    }
  } finally {
    // Deleting the clock deletes its customer and subscription.
    await stripe.testHelpers.testClocks.del(clock.id).catch(() => {});
    await admin.auth.admin.deleteUser(player.id);
  }
});
