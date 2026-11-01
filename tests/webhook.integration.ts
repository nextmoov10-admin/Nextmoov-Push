// Run: node --conditions=react-server --import tsx tests/webhook.integration.ts
// Uses the real Supabase project and the Stripe test account. Events are signed
// with the real secret and given to the route's POST handler. Test users and
// Stripe customers are always removed; one archived product remains per run.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type Stripe from "stripe";
import { POST } from "../src/app/api/stripe/webhook/route";
import { syncSubscription } from "../src/lib/server/billing";
import { getAdmin } from "../src/lib/server/admin";
import { getStripe, priceIdFor } from "../src/lib/server/stripe";
import { packs, plans } from "../src/lib/plans";

process.loadEnvFile(".env.local");

const stripe = () => getStripe();
const admin = () => getAdmin();

function sign(payload: string, timestamp?: number) {
  return stripe().webhooks.generateTestHeaderString({
    payload,
    secret: process.env.STRIPE_WEBHOOK_SECRET!,
    ...(timestamp ? { timestamp } : {}),
  });
}

function eventBody(type: string, object: unknown) {
  return JSON.stringify({
    id: `evt_test_${randomUUID()}`,
    object: "event",
    type,
    data: { object },
  });
}

function deliver(type: string, object: unknown) {
  const body = eventBody(type, object);
  return POST(
    new Request("http://x/api/stripe/webhook", {
      method: "POST",
      body,
      headers: { "stripe-signature": sign(body) },
    }),
  );
}

async function delivered(type: string, object: unknown) {
  const res = await deliver(type, object);
  assert.equal(res.status, 200, `${type} should return 200`);
}

async function balance(user: string) {
  const { data, error } = await admin()
    .from("moves_ledger")
    .select("amount")
    .eq("user_id", user);
  assert.ifError(error);
  return data!.reduce((sum, row) => sum + row.amount, 0);
}

async function subscriptionRow(user: string) {
  const { data, error } = await admin()
    .from("subscriptions")
    .select("*")
    .eq("user_id", user)
    .maybeSingle();
  assert.ifError(error);
  return data;
}

async function customerLink(user: string) {
  const { data, error } = await admin()
    .from("stripe_customers")
    .select("stripe_customer_id")
    .eq("user_id", user)
    .maybeSingle();
  assert.ifError(error);
  return data?.stripe_customer_id ?? null;
}

async function linkCustomer(user: string, customer: string) {
  const { error } = await admin()
    .from("stripe_customers")
    .insert({ user_id: user, stripe_customer_id: customer });
  assert.ifError(error);
}

const newCustomer = (params: Stripe.CustomerCreateParams = {}) =>
  stripe().customers.create({
    payment_method: "pm_card_visa",
    invoice_settings: { default_payment_method: "pm_card_visa" },
    ...params,
  });

/** Gives a test a throwaway player and Stripe customer, removed afterwards. */
async function withPlayer(
  run: (p: { user: string; customer: string }) => Promise<void>,
) {
  const created = await admin().auth.admin.createUser({
    email: `webhook-${randomUUID()}@example.com`,
    password: `Pw-${randomUUID()}`,
    email_confirm: true,
  });
  assert.ifError(created.error);
  const user = created.data.user!.id;
  const customer = await newCustomer();
  try {
    await run({ user, customer: customer.id });
  } finally {
    await stripe().customers.del(customer.id);
    await admin().auth.admin.deleteUser(user);
  }
}

/** A real open Checkout session. Stripe cannot pay it by API, so tests set the paid fields. */
async function packSession(
  customer: string,
  lineItem: Stripe.Checkout.SessionCreateParams.LineItem,
  metadata: Record<string, string>,
) {
  return stripe().checkout.sessions.create({
    mode: "payment",
    customer,
    line_items: [lineItem],
    success_url: "https://example.com/ok",
    metadata,
  });
}

const paid = (session: Stripe.Checkout.Session) => ({
  ...session,
  status: "complete",
  payment_status: "paid",
});

async function newSubscription(
  customer: string,
  lookupKey: string,
  metadata: Record<string, string>,
) {
  return stripe().subscriptions.create({
    customer,
    items: [{ price: await priceIdFor(lookupKey) }],
    metadata,
  });
}

const latestInvoice = (subscription: Stripe.Subscription) =>
  stripe().invoices.retrieve(subscription.latest_invoice as string);

test("rejects a missing, invalid or stale signature with 400", async () => {
  const body = eventBody("invoice.paid", { id: "in_x" });
  const url = "http://x/api/stripe/webhook";
  const post = (signature?: string) =>
    POST(
      new Request(url, {
        method: "POST",
        body,
        headers: signature ? { "stripe-signature": signature } : {},
      }),
    );
  assert.equal((await post()).status, 400);
  assert.equal((await post("t=1,v1=nope")).status, 400);
  const stale = Math.floor(Date.now() / 1000) - 3600;
  assert.equal((await post(sign(body, stale))).status, 400);
  // A signature over another body must not pass either.
  assert.equal((await post(sign(`${body} `))).status, 400);
});

test("an event type the webhook does not use returns 200", async () => {
  await delivered("customer.created", { id: "cus_x" });
});

test("paid pack session credits its Moves once, even replayed", async () => {
  await withPlayer(async ({ user, customer }) => {
    const session = await packSession(
      customer,
      { price: await priceIdFor(packs.pack_25.lookupKey), quantity: 1 },
      { user_id: user },
    );
    await delivered("checkout.session.completed", paid(session));
    assert.equal(await balance(user), 25);
    await delivered("checkout.session.completed", paid(session));
    assert.equal(await balance(user), 25);
    assert.equal(await customerLink(user), customer);
    await stripe().checkout.sessions.expire(session.id);
  });
});

test("a pack bought twice in one session credits both", async () => {
  await withPlayer(async ({ user, customer }) => {
    const session = await packSession(
      customer,
      { price: await priceIdFor(packs.pack_10.lookupKey), quantity: 2 },
      { user_id: user },
    );
    await delivered("checkout.session.completed", paid(session));
    assert.equal(await balance(user), 20);
    await stripe().checkout.sessions.expire(session.id);
  });
});

test("an unpaid session or a subscription session credits nothing", async () => {
  await withPlayer(async ({ user, customer }) => {
    const session = await packSession(
      customer,
      { price: await priceIdFor(packs.pack_10.lookupKey), quantity: 1 },
      { user_id: user },
    );
    await delivered("checkout.session.completed", {
      ...session,
      status: "complete",
      payment_status: "unpaid",
    });
    await delivered("checkout.session.completed", {
      ...paid(session),
      mode: "subscription",
    });
    assert.equal(await balance(user), 0);
    await stripe().checkout.sessions.expire(session.id);
  });
});

test("a pack without a usable user is acknowledged and credits nothing, unless the customer is linked", async () => {
  await withPlayer(async ({ user, customer }) => {
    const price = await priceIdFor(packs.pack_50.lookupKey);
    const session = await packSession(customer, { price, quantity: 1 }, {});

    await delivered("checkout.session.completed", paid(session));
    assert.equal(await balance(user), 0);

    for (const user_id of ["not-a-uuid", randomUUID()]) {
      await delivered("checkout.session.completed", {
        ...paid(session),
        metadata: { user_id },
      });
    }
    assert.equal(await balance(user), 0);

    await linkCustomer(user, customer);
    await delivered("checkout.session.completed", paid(session));
    assert.equal(await balance(user), 50);
    await stripe().checkout.sessions.expire(session.id);
  });
});

test("invoice.paid subscription_create credits the plan once", async () => {
  await withPlayer(async ({ user, customer }) => {
    const sub = await newSubscription(customer, plans.premium.lookupKey, {
      user_id: user,
    });
    const invoice = await latestInvoice(sub);
    assert.equal(invoice.billing_reason, "subscription_create");
    await delivered("invoice.paid", invoice);
    assert.equal(await balance(user), 45);
    await delivered("invoice.paid", invoice);
    assert.equal(await balance(user), 45);
    assert.equal(await customerLink(user), customer);
  });
});

test("invoice.paid finds the player through stripe_customers, or credits nothing", async () => {
  await withPlayer(async ({ user, customer }) => {
    const sub = await newSubscription(customer, plans.medium.lookupKey, {});
    const invoice = await latestInvoice(sub);
    await delivered("invoice.paid", invoice);
    assert.equal(await balance(user), 0);
    await linkCustomer(user, customer);
    await delivered("invoice.paid", invoice);
    assert.equal(await balance(user), 20);
  });
});

test("an account that no longer exists is acknowledged, for credit and sync", async () => {
  await withPlayer(async ({ customer }) => {
    const sub = await newSubscription(customer, plans.starter.lookupKey, {
      user_id: randomUUID(),
    });
    await delivered("invoice.paid", await latestInvoice(sub));
    await delivered("customer.subscription.created", sub);
  });
});

test("upgrade invoice credits nothing, the next cycle credits the new plan and ignores prorations, replay nothing", async () => {
  const now = Math.floor(Date.now() / 1000);
  const clock = await stripe().testHelpers.testClocks.create({
    frozen_time: now,
  });
  const created = await admin().auth.admin.createUser({
    email: `webhook-${randomUUID()}@example.com`,
    password: `Pw-${randomUUID()}`,
    email_confirm: true,
  });
  assert.ifError(created.error);
  const user = created.data.user!.id;
  try {
    const customer = await newCustomer({ test_clock: clock.id });
    const sub = await newSubscription(customer.id, plans.starter.lookupKey, {
      user_id: user,
    });
    await delivered("invoice.paid", await latestInvoice(sub));
    assert.equal(await balance(user), 12);

    const upgraded = await stripe().subscriptions.update(sub.id, {
      items: [
        {
          id: sub.items.data[0].id,
          price: await priceIdFor(plans.medium.lookupKey),
        },
      ],
      proration_behavior: "always_invoice",
    });
    const upgrade = await latestInvoice(upgraded);
    assert.equal(upgrade.billing_reason, "subscription_update");
    await delivered("invoice.paid", upgrade);
    assert.equal(await balance(user), 12);

    // Billed on the next cycle: that invoice also carries medium proration lines.
    await stripe().subscriptions.update(sub.id, {
      items: [
        {
          id: sub.items.data[0].id,
          price: await priceIdFor(plans.premium.lookupKey),
        },
      ],
      proration_behavior: "create_prorations",
    });

    await stripe().testHelpers.testClocks.advance(clock.id, {
      frozen_time: now + 35 * 24 * 3600,
    });
    for (let i = 0; ; i++) {
      const { status } = await stripe().testHelpers.testClocks.retrieve(clock.id);
      if (status === "ready") break;
      assert.ok(i < 120, "test clock did not finish advancing");
      await sleep(1000);
    }
    const { data: invoices } = await stripe().invoices.list({
      subscription: sub.id,
    });
    const cycle = invoices.find((i) => i.billing_reason === "subscription_cycle");
    assert.ok(cycle, "no subscription_cycle invoice");
    assert.equal(cycle.status, "paid");
    const { data: lines } = await stripe().invoices.listLineItems(cycle.id, {
      limit: 100,
    });
    assert.ok(
      lines.some((l) => l.parent?.subscription_item_details?.proration),
      "the cycle invoice should carry proration lines",
    );

    await delivered("invoice.paid", cycle);
    assert.equal(await balance(user), 57);
    await delivered("invoice.paid", cycle);
    assert.equal(await balance(user), 57);
  } finally {
    await stripe().testHelpers.testClocks.del(clock.id);
    await admin().auth.admin.deleteUser(user);
  }
});

test("updated before created stores what Stripe says, not the event payload", async () => {
  await withPlayer(async ({ user, customer }) => {
    const sub = await newSubscription(customer, plans.medium.lookupKey, {
      user_id: user,
    });
    const stale = { ...sub, status: "incomplete", metadata: {} };
    await delivered("customer.subscription.updated", stale);

    const row = await subscriptionRow(user);
    assert.equal(row?.stripe_subscription_id, sub.id);
    assert.equal(row?.stripe_customer_id, customer);
    assert.equal(row?.plan, "medium");
    assert.equal(row?.status, "active");
    assert.equal(row?.cancel_at_period_end, false);
    assert.equal(
      new Date(row?.current_period_end).getTime(),
      sub.items.data[0].current_period_end * 1000,
    );
    assert.equal(await customerLink(user), customer);

    await stripe().subscriptions.update(sub.id, { cancel_at_period_end: true });
    await delivered("customer.subscription.created", stale);
    const after = await subscriptionRow(user);
    assert.equal(after?.status, "active");
    assert.equal(after?.cancel_at_period_end, true);
  });
});

test("deleted, then created replayed, stays canceled", async () => {
  await withPlayer(async ({ user, customer }) => {
    const sub = await newSubscription(customer, plans.starter.lookupKey, {
      user_id: user,
    });
    await syncSubscription(sub.id);
    assert.equal((await subscriptionRow(user))?.status, "active");

    const canceled = await stripe().subscriptions.cancel(sub.id);
    await delivered("customer.subscription.deleted", canceled);
    assert.equal((await subscriptionRow(user))?.status, "canceled");

    await delivered("customer.subscription.created", sub);
    const row = await subscriptionRow(user);
    assert.equal(row?.status, "canceled");
    assert.equal(row?.stripe_subscription_id, sub.id);
  });
});

test("a deleted subscription that is not the stored one leaves the active row alone", async () => {
  await withPlayer(async ({ user, customer }) => {
    const metadata = { user_id: user };
    const first = await newSubscription(customer, plans.starter.lookupKey, metadata);
    await syncSubscription(first.id);
    const firstCanceled = await stripe().subscriptions.cancel(first.id);

    const second = await newSubscription(customer, plans.premium.lookupKey, metadata);
    await delivered("customer.subscription.created", second);
    assert.equal((await subscriptionRow(user))?.stripe_subscription_id, second.id);

    await delivered("customer.subscription.deleted", firstCanceled);
    await delivered("customer.subscription.updated", firstCanceled);
    const row = await subscriptionRow(user);
    assert.equal(row?.stripe_subscription_id, second.id);
    assert.equal(row?.plan, "premium");
    assert.equal(row?.status, "active");

    // The stored subscription ending is still recorded.
    const secondCanceled = await stripe().subscriptions.cancel(second.id);
    await delivered("customer.subscription.deleted", secondCanceled);
    const finalRow = await subscriptionRow(user);
    assert.equal(finalRow?.stripe_subscription_id, second.id);
    assert.equal(finalRow?.status, "canceled");
  });
});

test("a canceled subscription with no row yet is stored as canceled", async () => {
  await withPlayer(async ({ user, customer }) => {
    const sub = await newSubscription(customer, plans.starter.lookupKey, {
      user_id: user,
    });
    const canceled = await stripe().subscriptions.cancel(sub.id);
    await delivered("customer.subscription.deleted", canceled);
    const row = await subscriptionRow(user);
    assert.equal(row?.stripe_subscription_id, sub.id);
    assert.equal(row?.status, "canceled");
  });
});

test("sync finds the player through stripe_customers, or stores nothing", async () => {
  await withPlayer(async ({ user, customer }) => {
    const sub = await newSubscription(customer, plans.premium.lookupKey, {});
    await delivered("customer.subscription.created", sub);
    assert.equal(await subscriptionRow(user), null);

    await linkCustomer(user, customer);
    await delivered("customer.subscription.updated", sub);
    assert.equal((await subscriptionRow(user))?.stripe_subscription_id, sub.id);
  });
});

test("an unknown lookup key is acknowledged and changes nothing", async () => {
  const product = await stripe().products.create({
    name: `webhook-test-${randomUUID()}`,
    metadata: { test: "webhook-integration" },
  });
  try {
    const price = await stripe().prices.create({
      product: product.id,
      currency: "eur",
      unit_amount: 100,
      recurring: { interval: "month" },
    });
    const oneTime = await stripe().prices.create({
      product: product.id,
      currency: "eur",
      unit_amount: 100,
    });
    await withPlayer(async ({ user, customer }) => {
      const session = await packSession(
        customer,
        { price: oneTime.id, quantity: 1 },
        { user_id: user },
      );
      await delivered("checkout.session.completed", paid(session));
      assert.equal(await balance(user), 0);
      await stripe().checkout.sessions.expire(session.id);

      const sub = await stripe().subscriptions.create({
        customer,
        items: [{ price: price.id }],
        metadata: { user_id: user },
      });
      await delivered("invoice.paid", await latestInvoice(sub));
      assert.equal(await balance(user), 0);
      await delivered("customer.subscription.created", sub);
      assert.equal(await subscriptionRow(user), null);
    });
    await stripe().prices.update(price.id, { active: false });
    await stripe().prices.update(oneTime.id, { active: false });
  } finally {
    await stripe().products.update(product.id, { active: false });
  }
});

test("a technical error returns 500 so Stripe retries, and credits nothing", async () => {
  await withPlayer(async ({ user, customer }) => {
    const missing = `missing_${randomUUID().replaceAll("-", "")}`;
    const results = await Promise.all([
      deliver("customer.subscription.updated", { id: `sub_${missing}` }),
      deliver("invoice.paid", {
        id: `in_${missing}`,
        billing_reason: "subscription_create",
        parent: {
          type: "subscription_details",
          subscription_details: { subscription: `sub_${missing}` },
        },
      }),
      deliver("checkout.session.completed", {
        id: `cs_test_${missing}`,
        mode: "payment",
        payment_status: "paid",
        customer,
        metadata: { user_id: user },
      }),
    ]);
    assert.deepEqual(
      results.map((r) => r.status),
      [500, 500, 500],
    );
    assert.equal(await balance(user), 0);
  });
});
