// Run: node --conditions=react-server --import tsx tests/routes.integration.ts
// Real Supabase project and Stripe test account. Users, customers and sessions
// are cleaned in finally.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { POST as checkout } from "../src/app/api/checkout/route";
import { POST as portal } from "../src/app/api/portal/route";
import { GET as account } from "../src/app/api/account/route";
import { POST as spend } from "../src/app/api/spend/route";
import { GET as guide } from "../src/app/api/guides/[id]/route";
import { getStripe, priceIdFor } from "../src/lib/server/stripe";
import { packs, plans } from "../src/lib/plans";
import { loadTestEnv } from "./env";

loadTestEnv();

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  opts,
);
const anon = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  opts,
);
const stripe = () => getStripe();

type Player = { id: string; token: string };

/** The member area is for subscribers: gives the player an active subscription. */
const subscribe = async (id: string) =>
  assert.ifError(
    (
      await service.from("subscriptions").insert({
        user_id: id,
        stripe_customer_id: `cus_test_${id}`,
        stripe_subscription_id: `sub_test_${id}`,
        plan: "starter",
        status: "active",
        current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
      })
    ).error,
  );

async function withPlayer(fn: (p: Player, cleanup: (fn: () => Promise<void>) => void) => Promise<void>) {
  const email = `routes-${randomUUID()}@example.com`;
  const password = `Pw-${randomUUID()}`;
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  const id = created.data.user!.id;
  const cleanups: Array<() => Promise<void>> = [];
  try {
    const s = await anon.auth.signInWithPassword({ email, password });
    assert.ifError(s.error);
    await fn({ id, token: s.data.session!.access_token }, (c) => void cleanups.push(c));
  } finally {
    for (const c of cleanups) await c().catch(() => {});
    const { data } = await service.from("stripe_customers").select("stripe_customer_id").eq("user_id", id);
    for (const row of data ?? [])
      await stripe().customers.del(row.stripe_customer_id).catch(() => {});
    await service.auth.admin.deleteUser(id);
  }
}

const post = (path: string, token: string | null, body?: unknown, raw?: string) =>
  new Request(`http://x${path}`, {
    method: "POST",
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      "content-type": "application/json",
    },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
const get = (token: string | null) =>
  new Request("http://x/api/account", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

const expire = (url: string) => async () => {
  const id = /\/(cs_test_[A-Za-z0-9]+)/.exec(url)?.[1];
  if (id) await stripe().checkout.sessions.expire(id);
};
async function sessionOf(url: string) {
  const id = /(cs_test_[A-Za-z0-9]+)/.exec(url)![1];
  return stripe().checkout.sessions.retrieve(id, { expand: ["line_items", "subscription"] });
}
async function customerOf(id: string) {
  const { data } = await service.from("stripe_customers").select("stripe_customer_id").eq("user_id", id).maybeSingle();
  return data?.stripe_customer_id ?? null;
}
async function makeActive(id: string, status = "active") {
  const { error } = await service.from("subscriptions").upsert({
    user_id: id, plan: "medium", status, stripe_customer_id: "cus_fake",
    stripe_subscription_id: "sub_fake", current_period_end: new Date(Date.now() + 864e5).toISOString(),
    cancel_at_period_end: true,
  }, { onConflict: "user_id" });
  assert.ifError(error);
}

test("all routes answer 401 without a token", async () => {
  for (const res of [
    await checkout(post("/api/checkout", null, { product: "starter" })),
    await portal(post("/api/portal", null)),
    await account(get(null)),
  ]) {
    assert.equal(res.status, 401);
  }
});

test("checkout rejects bad bodies and unknown products with 400", async () => {
  await withPlayer(async (p) => {
    assert.equal((await checkout(post("/api/checkout", p.token, undefined, "{nope"))).status, 400);
    for (const product of ["nope", "toString", "__proto__", "constructor", "", 5, null])
      assert.equal((await checkout(post("/api/checkout", p.token, { product }))).status, 400, String(product));
    assert.equal((await checkout(post("/api/checkout", p.token, null))).status, 400);
    assert.equal((await checkout(post("/api/checkout", p.token, []))).status, 400);
    assert.equal((await account(get(p.token))).status, 200);
  });
});

test("plan session: amount, metadata, urls, locale", async () => {
  await withPlayer(async (p, cleanup) => {
    const res = await checkout(post("/api/checkout", p.token, { product: "medium" }));
    assert.equal(res.status, 200);
    const { url } = await res.json();
    cleanup(expire(url));
    const s = await sessionOf(url);
    assert.equal(s.mode, "subscription");
    assert.equal(s.amount_total, plans.medium.priceCents);
    assert.equal(s.metadata?.user_id, p.id);
    assert.equal(s.locale, "fr");
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    assert.equal(s.success_url, `${site}/app/?paiement=ok#dashboard`);
    assert.equal(s.cancel_url, `${site}/app/?paiement=annule#dashboard`);
    // The subscription only exists once paid: its metadata is on the session's setup.
    assert.equal(s.customer, await customerOf(p.id));
  });
});

test("pack session: amount, payment intent metadata", async () => {
  await withPlayer(async (p, cleanup) => {
    // A recharge comes on top of a subscription, never instead of one.
    assert.equal((await checkout(post("/api/checkout", p.token, { product: "pack_25" }))).status, 403);
    await subscribe(p.id);
    const res = await checkout(post("/api/checkout", p.token, { product: "pack_25" }));
    assert.equal(res.status, 200);
    const { url } = await res.json();
    cleanup(expire(url));
    const s = await sessionOf(url);
    assert.equal(s.mode, "payment");
    assert.equal(s.amount_total, packs.pack_25.priceCents);
    assert.equal(s.metadata?.user_id, p.id);
    assert.equal(s.locale, "fr");
  });
});

test("subscription_data metadata is sent to Stripe", async () => {
  await withPlayer(async (p, cleanup) => {
    const calls: Array<Record<string, any>> = [];
    const s = stripe();
    const original = s.checkout.sessions.create.bind(s.checkout.sessions);
    (s.checkout.sessions as any).create = (params: any, o: any) => {
      calls.push(params);
      return original(params, o);
    };
    try {
      const plan = await (await checkout(post("/api/checkout", p.token, { product: "starter" }))).json();
      cleanup(expire(plan.url));
      await subscribe(p.id);
      const pack = await (await checkout(post("/api/checkout", p.token, { product: "pack_10" }))).json();
      cleanup(expire(pack.url));
    } finally {
      (s.checkout.sessions as any).create = original;
    }
    assert.equal(calls[0].subscription_data.metadata.user_id, p.id);
    assert.equal(calls[1].payment_intent_data.metadata.user_id, p.id);
  });
});

test("the same Stripe customer is reused at the second purchase", async () => {
  await withPlayer(async (p, cleanup) => {
    await subscribe(p.id);
    const a = await (await checkout(post("/api/checkout", p.token, { product: "pack_10" }))).json();
    cleanup(expire(a.url));
    const first = await customerOf(p.id);
    assert.ok(first);
    const b = await (await checkout(post("/api/checkout", p.token, { product: "pack_50" }))).json();
    cleanup(expire(b.url));
    assert.equal(await customerOf(p.id), first);
    assert.equal((await sessionOf(b.url)).customer, first);
  });
});

test("active player: plan goes to the portal, pack to Checkout", async () => {
  for (const status of ["active", "past_due"]) {
    await withPlayer(async (p, cleanup) => {
    await subscribe(p.id);
      await makeActive(p.id, status);
      assert.deepEqual(await (await checkout(post("/api/checkout", p.token, { product: "premium" }))).json(), { portal: true });
      const res = await checkout(post("/api/checkout", p.token, { product: "pack_10" }));
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.url);
      cleanup(expire(body.url));
    });
  }
});

test("canceled subscription may buy a plan again", async () => {
  await withPlayer(async (p, cleanup) => {
    await makeActive(p.id, "canceled");
    const body = await (await checkout(post("/api/checkout", p.token, { product: "starter" }))).json();
    assert.ok(body.url);
    cleanup(expire(body.url));
  });
});

test("portal: 404 without a customer, url with one", async () => {
  await withPlayer(async (p, cleanup) => {
    assert.equal((await portal(post("/api/portal", p.token))).status, 404);
    const c = await stripe().customers.create({ metadata: { user_id: p.id } });
    cleanup(async () => void (await stripe().customers.del(c.id)));
    await service.from("stripe_customers").upsert({ user_id: p.id, stripe_customer_id: c.id }, { onConflict: "user_id" });
    const res = await portal(post("/api/portal", p.token));
    assert.equal(res.status, 200);
    assert.match((await res.json()).url, /^https:\/\/billing\.stripe\.com\//);
  });
});

test("account: empty player, then plan, ledger and purchases", async () => {
  await withPlayer(async (p) => {
    const empty = await (await account(get(p.token))).json();
    assert.deepEqual(empty, {
      balance: 0, plan: null, status: null, currentPeriodEnd: null,
      cancelAtPeriodEnd: false, ledger: [], purchases: [], admin: false,
    });
    await makeActive(p.id);
    for (let i = 0; i < 25; i++) {
      const { error } = await service.rpc("credit_moves", {
        p_user: p.id, p_amount: 1, p_kind: "pack", p_reference: `t-${p.id}-${i}`, p_label: `l${i}`,
      });
      assert.ifError(error);
    }
    const spent = await service.rpc("spend_moves", {
      p_user: p.id, p_type: "contact", p_id: "abc", p_moves: 1, p_label: "x",
    });
    assert.ifError(spent.error);
    const body = await (await account(get(p.token))).json();
    assert.equal(body.balance, 24);
    assert.equal(body.plan, "medium");
    assert.equal(body.status, "active");
    assert.equal(body.cancelAtPeriodEnd, true);
    assert.ok(body.currentPeriodEnd);
    assert.equal(body.ledger.length, 20);
    assert.equal(body.ledger[0].kind, "contact");
    assert.ok(!("user_id" in body.ledger[0]));
    assert.deepEqual(body.purchases, [{ item_type: "contact", item_id: "abc" }]);
  });
});

test("Stripe failure gives a 502 without details", async () => {
  await withPlayer(async (p) => {
    const s = stripe();
    const original = s.customers.create.bind(s.customers);
    (s.customers as any).create = async () => {
      throw new Error("secret internal detail sk_test_xxx");
    };
    try {
      const res = await checkout(post("/api/checkout", p.token, { product: "starter" }));
      assert.equal(res.status, 502);
      const text = await res.text();
      assert.ok(!text.includes("secret"));
      assert.deepEqual(JSON.parse(text), { error: "payment_unavailable" });
    } finally {
      (s.customers as any).create = original;
    }
  });
});

const idOfUrl = (url: string) => /(cs_test_[A-Za-z0-9]+)/.exec(url)![1];
const statusOf = async (url: string) =>
  (await stripe().checkout.sessions.retrieve(idOfUrl(url))).status;

test("asking for another plan expires the open session of the first", async () => {
  await withPlayer(async (p, cleanup) => {
    const a = await (await checkout(post("/api/checkout", p.token, { product: "starter" }))).json();
    cleanup(expire(a.url));
    assert.equal(await statusOf(a.url), "open");
    const b = await (await checkout(post("/api/checkout", p.token, { product: "premium" }))).json();
    cleanup(expire(b.url));
    assert.equal(await statusOf(a.url), "expired");
    assert.equal(await statusOf(b.url), "open");
    const open = await stripe().checkout.sessions.list({
      customer: (await customerOf(p.id))!, status: "open",
    });
    assert.equal(open.data.length, 1);
  });
});

test("a live Stripe subscription sends a plan request to the portal before any webhook", async () => {
  await withPlayer(async (p, cleanup) => {
    // A recharge needs a subscription: one is recorded for this first purchase only, then
    // taken away, so that the plan request below meets Stripe before any webhook.
    await subscribe(p.id);
    const first = await (await checkout(post("/api/checkout", p.token, { product: "pack_10" }))).json();
    cleanup(expire(first.url));
    assert.ifError((await service.from("subscriptions").delete().eq("user_id", p.id)).error);
    const customer = (await customerOf(p.id))!;
    const pm = await stripe().paymentMethods.attach("pm_card_visa", { customer });
    await stripe().customers.update(customer, { invoice_settings: { default_payment_method: pm.id } });
    const sub = await stripe().subscriptions.create({
      customer, items: [{ price: await (await import("../src/lib/server/stripe")).priceIdFor(plans.starter.lookupKey) }],
    });
    cleanup(async () => void (await stripe().subscriptions.cancel(sub.id)));
    assert.deepEqual(await (await checkout(post("/api/checkout", p.token, { product: "premium" }))).json(), { portal: true });
  });
});

test("double click gives one open session; a click after expiry gives a live url", async () => {
  await withPlayer(async (p, cleanup) => {
    await subscribe(p.id);
    const [a, b] = await Promise.all(
      [0, 1].map(async () => (await checkout(post("/api/checkout", p.token, { product: "pack_25" }))).json()),
    );
    assert.ok(a.url && b.url);
    cleanup(expire(a.url));
    assert.equal(idOfUrl(a.url), idOfUrl(b.url));
    const list = await stripe().checkout.sessions.list({ customer: (await customerOf(p.id))!, status: "open" });
    assert.equal(list.data.length, 1);
    const again = await (await checkout(post("/api/checkout", p.token, { product: "pack_25" }))).json();
    assert.equal(again.url, a.url);

    await stripe().checkout.sessions.expire(idOfUrl(a.url));
    const after = await (await checkout(post("/api/checkout", p.token, { product: "pack_25" }))).json();
    cleanup(expire(after.url));
    assert.notEqual(idOfUrl(after.url), idOfUrl(a.url));
    assert.equal(await statusOf(after.url), "open");
  });
});

test("a customer deleted in Stripe is replaced at checkout and cleared at the portal", async () => {
  await withPlayer(async (p, cleanup) => {
    await subscribe(p.id);
    const old = await stripe().customers.create({ metadata: { user_id: p.id } });
    await service.from("stripe_customers").upsert({ user_id: p.id, stripe_customer_id: old.id }, { onConflict: "user_id" });
    await stripe().customers.del(old.id);
    const res = await checkout(post("/api/checkout", p.token, { product: "pack_10" }));
    assert.equal(res.status, 200);
    const { url } = await res.json();
    cleanup(expire(url));
    const fresh = await customerOf(p.id);
    assert.ok(fresh && fresh !== old.id);
    assert.equal((await sessionOf(url)).customer, fresh);

    await stripe().customers.del(fresh);
    assert.equal((await portal(post("/api/portal", p.token))).status, 404);
    assert.equal(await customerOf(p.id), null);
  });
});

test("a missing NEXT_PUBLIC_SITE_URL fails clearly, without building undefined links", async () => {
  await withPlayer(async (p) => {
    await subscribe(p.id);
    const saved = process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    try {
      const res = await checkout(post("/api/checkout", p.token, { product: "pack_10" }));
      assert.equal(res.status, 502);
      assert.equal((await portal(post("/api/portal", p.token))).status, 502);
    } finally {
      process.env.NEXT_PUBLIC_SITE_URL = saved;
    }
  });
});

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const guideReq = (token: string | null) =>
  new Request("http://x/api/guides/message", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
async function grant(id: string, plan: string, status: string) {
  const { error } = await service.from("subscriptions").upsert({
    user_id: id, plan, status, stripe_customer_id: "cus_fake",
    stripe_subscription_id: `sub_${id}`, current_period_end: new Date(Date.now() + 864e5).toISOString(),
  });
  assert.ifError(error);
}
async function credit(id: string, moves: number) {
  const { error } = await service.rpc("credit_moves", {
    p_user: id, p_amount: moves, p_kind: "pack", p_reference: `test:${randomUUID()}`, p_label: "Test",
  });
  assert.ifError(error);
}

test("spend reads the price from the catalogue and never trusts the request", async () => {
  await withPlayer(async (p) => {
    await subscribe(p.id);
    await credit(p.id, 10);
    const res = await spend(post("/api/spend", p.token, { type: "application", id: "opp-1", moves: 0, cost: 0 }));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { result: "ok", balance: 6 }); // opp-1 costs 4
    const { data } = await service.from("moves_ledger").select("amount, label").eq("user_id", p.id).eq("kind", "application");
    assert.deepEqual(data, [{ amount: -4, label: "Candidature · FC Horizon" }]);
  });
});

test("spend: duplicate keeps the balance, insufficient does not debit", async () => {
  await withPlayer(async (p) => {
    await subscribe(p.id);
    await credit(p.id, 5);
    assert.equal((await (await spend(post("/api/spend", p.token, { type: "contact", id: "contact-1" }))).json()).result, "ok");
    const dup = await (await spend(post("/api/spend", p.token, { type: "contact", id: "contact-1" }))).json();
    assert.deepEqual(dup, { result: "duplicate", balance: 1 });
    const poor = await (await spend(post("/api/spend", p.token, { type: "application", id: "opp-2" }))).json();
    assert.deepEqual(poor, { result: "insufficient", balance: 1 });
  });
});

test("spend: a free contact is ok without a negative ledger line", async () => {
  await withPlayer(async (p) => {
    await subscribe(p.id);
    const free = (await import("../src/lib/catalogue")).contacts.find((c) => c.cost === 0)!;
    const res = await (await spend(post("/api/spend", p.token, { type: "contact", id: free.id }))).json();
    assert.deepEqual(res, { result: "ok", balance: 0 });
    const { data } = await service.from("moves_ledger").select("amount").eq("user_id", p.id);
    assert.equal(data!.filter((r) => r.amount < 0).length, 0);
    const { data: owned } = await service.from("purchases").select("item_id").eq("user_id", p.id);
    assert.deepEqual(owned, [{ item_id: free.id }]);
  });
});

test("spend: a closed opportunity returns closed without debit (server clock)", async () => {
  await withPlayer(async (p) => {
    await subscribe(p.id);
    await credit(p.id, 10);
    const realNow = Date.now;
    Date.now = () => Date.parse("2028-01-01T00:00:00Z");
    try {
      const res = await (await spend(post("/api/spend", p.token, { type: "application", id: "opp-1" }))).json();
      assert.deepEqual(res, { result: "closed", balance: 10 });
    } finally {
      Date.now = realNow;
    }
    const { data } = await service.from("purchases").select("id").eq("user_id", p.id);
    assert.equal(data!.length, 0);
  });
});

test("spend: already applied, then closed, stays duplicate without debit", async () => {
  await withPlayer(async (p) => {
    await subscribe(p.id);
    await credit(p.id, 10);
    assert.equal((await (await spend(post("/api/spend", p.token, { type: "application", id: "opp-1" }))).json()).result, "ok");
    const realNow = Date.now;
    Date.now = () => Date.parse("2028-01-01T00:00:00Z");
    try {
      const again = await (await spend(post("/api/spend", p.token, { type: "application", id: "opp-1" }))).json();
      assert.deepEqual(again, { result: "duplicate", balance: 6 });
    } finally {
      Date.now = realNow;
    }
  });
});

test("spend: rejects bad input and missing tokens", async () => {
  await withPlayer(async (p) => {
    await subscribe(p.id);
    const status = async (t: string | null, body?: unknown, raw?: string) =>
      (await spend(post("/api/spend", t, body, raw))).status;
    assert.equal(await status(null, { type: "contact", id: "contact-1" }), 401);
    assert.equal(await status(p.token, { type: "gift", id: "contact-1" }), 400);
    assert.equal(await status(p.token, { type: "contact", id: "nope" }), 400);
    assert.equal(await status(p.token, { type: "contact", id: "opp-1" }), 400);
    assert.equal(await status(p.token, { type: "contact", id: "toString" }), 400);
    assert.equal(await status(p.token, { type: "contact", id: 3 }), 400);
    assert.equal(await status(p.token, undefined, "{nope"), 400);
    assert.equal(await status(p.token, undefined, "null"), 400);
  });
});

test("guides: Medium and Premium read, others do not, status rules apply", async () => {
  assert.equal((await guide(guideReq(null), ctx("message"))).status, 401);
  await withPlayer(async (p) => {
    assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 403); // no offer
    await grant(p.id, "starter", "active");
    assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 403);
    await grant(p.id, "medium", "active");
    const ok = await guide(guideReq(p.token), ctx("message"));
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.ok(Array.isArray(body.paragraphs) && body.paragraphs.length > 0);
    await grant(p.id, "medium", "trialing");
    assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 200);
    await grant(p.id, "medium", "past_due");
    assert.equal((await guide(guideReq(p.token), ctx("cv"))).status, 200);
    await grant(p.id, "premium", "active");
    assert.equal((await guide(guideReq(p.token), ctx("trial"))).status, 200);
    await grant(p.id, "premium", "canceled");
    assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 403);
    await grant(p.id, "premium", "active");
    assert.equal((await guide(guideReq(p.token), ctx("unknown"))).status, 404);
    assert.equal((await guide(guideReq(p.token), ctx("constructor"))).status, 404);
  });
});

// Access must not outlive a subscription whose end event never arrived.
async function realSubscription(p: Player, cleanup: (fn: () => Promise<void>) => void) {
  const customer = await stripe().customers.create({
    payment_method: "pm_card_visa",
    invoice_settings: { default_payment_method: "pm_card_visa" },
  });
  cleanup(async () => void (await stripe().customers.del(customer.id)));
  const sub = await stripe().subscriptions.create({
    customer: customer.id,
    items: [{ price: await priceIdFor(plans.medium.lookupKey) }],
    metadata: { user_id: p.id },
  });
  return sub;
}
async function storeOverdue(id: string, sub: { id: string; customer: unknown }, daysAgo = 3) {
  const { error } = await service.from("subscriptions").upsert({
    user_id: id, plan: "medium", status: "active",
    stripe_customer_id: sub.customer as string, stripe_subscription_id: sub.id,
    current_period_end: new Date(Date.now() - daysAgo * 864e5).toISOString(),
    cancel_at_period_end: false,
  });
  assert.ifError(error);
}
/** Replaces subscriptions.retrieve for one run, and counts the calls. */
async function withRetrieve(
  fake: (original: (...a: any[]) => any, ...a: any[]) => any,
  run: (calls: () => number) => Promise<void>,
) {
  const s = stripe();
  const original = s.subscriptions.retrieve.bind(s.subscriptions);
  let calls = 0;
  (s.subscriptions as any).retrieve = (...a: any[]) => {
    calls++;
    return fake(original, ...a);
  };
  try {
    await run(() => calls);
  } finally {
    (s.subscriptions as any).retrieve = original;
  }
}

test("overdue row, subscription ended at Stripe: guide and account use the fresh state", async () => {
  await withPlayer(async (p, cleanup) => {
    const sub = await realSubscription(p, cleanup);
    await stripe().subscriptions.cancel(sub.id);
    await storeOverdue(p.id, sub);
    assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 403);
    await storeOverdue(p.id, sub);
    const body = await (await account(get(p.token))).json();
    assert.equal(body.status, "canceled");
    assert.equal(body.plan, "medium");
    assert.ok(!("stripe_subscription_id" in body));
  });
});

test("overdue row, subscription still live: the read returns the new period and access stays", async () => {
  await withPlayer(async (p, cleanup) => {
    const sub = await realSubscription(p, cleanup);
    await storeOverdue(p.id, sub);
    const body = await (await account(get(p.token))).json();
    assert.equal(body.status, "active");
    assert.ok(new Date(body.currentPeriodEnd).getTime() > Date.now());
    await storeOverdue(p.id, sub);
    assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 200);
    const { data } = await service.from("subscriptions").select("current_period_end").eq("user_id", p.id).single();
    assert.ok(new Date(data!.current_period_end!).getTime() > Date.now());
  });
});

test("a row that is not overdue, or not active, never calls Stripe", async () => {
  await withPlayer(async (p) => {
    const sub = { id: `sub_${p.id}`, customer: "cus_fake" };
    await withRetrieve(
      () => assert.fail("Stripe must not be called"),
      async (calls) => {
        await storeOverdue(p.id, sub, 1.9);
        assert.equal((await account(get(p.token))).status, 200);
        assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 200);
        await storeOverdue(p.id, sub, 30);
        const { error } = await service.from("subscriptions")
          .update({ status: "canceled" }).eq("user_id", p.id);
        assert.ifError(error);
        assert.equal((await account(get(p.token))).status, 200);
        assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 403);
        assert.equal(calls(), 0);
      },
    );
  });
});

test("a Stripe failure or hang during the check does not break the read", async () => {
  await withPlayer(async (p) => {
    const sub = { id: `sub_${p.id}`, customer: "cus_fake" };
    await storeOverdue(p.id, sub);
    const check = async (calls: () => number) => {
      const started = Date.now();
      const res = await account(get(p.token));
      assert.equal(res.status, 200);
      assert.equal((await res.json()).status, "active");
      assert.equal((await guide(guideReq(p.token), ctx("message"))).status, 200);
      // Under the browser's 8 s read timeout, for each of the two reads.
      assert.ok(Date.now() - started < 12_000);
      assert.equal(calls(), 2);
    };
    await withRetrieve(() => Promise.reject(new Error("stripe down")), check);
    await withRetrieve(() => new Promise(() => {}), check);
    await withRetrieve(() => { throw new Error("sync throw"); }, check);
  });
});

/** Holds every sessions.create until `count` sessions exist, as parallel requests would. */
async function withCreateBarrier(count: number, run: () => Promise<void>) {
  const s = stripe();
  const original = s.checkout.sessions.create.bind(s.checkout.sessions);
  let done = 0;
  let open: () => void = () => {};
  const all = new Promise<void>((r) => (open = r));
  (s.checkout.sessions as any).create = async (...a: any[]) => {
    const session = await (original as any)(...a);
    if (++done >= count) open();
    await Promise.race([all, new Promise((r) => setTimeout(r, 15_000))]);
    return session;
  };
  try {
    await run();
  } finally {
    (s.checkout.sessions as any).create = original;
  }
}

test("two simultaneous checkouts for different plans leave at most one payable session; a new click works", async () => {
  await withPlayer(async (p, cleanup) => {
    await withCreateBarrier(2, async () => {
      const replies = await Promise.all(
        ["starter", "premium"].map((product) => checkout(post("/api/checkout", p.token, { product }))),
      );
      const bodies = await Promise.all(replies.map((r) => r.json()));
      for (const b of bodies) if (b.url) cleanup(expire(b.url));
      const customer = (await customerOf(p.id))!;
      const open = await stripe().checkout.sessions.list({ customer, status: "open" });
      assert.ok(open.data.length <= 1, `${open.data.length} sessions still open`);
      // A staggered request can expire the url the other one just received:
      // that player reaches an expired page and clicks again, never pays twice.
    });
    const again = await (await checkout(post("/api/checkout", p.token, { product: "medium" }))).json();
    cleanup(expire(again.url));
    assert.equal(await statusOf(again.url), "open");
    const open = await stripe().checkout.sessions.list({ customer: (await customerOf(p.id))!, status: "open" });
    assert.equal(open.data.length, 1);
  });
});

test("a double click on the same plan keeps one open session", async () => {
  await withPlayer(async (p, cleanup) => {
    const [a, b] = await Promise.all(
      [0, 1].map(async () => (await checkout(post("/api/checkout", p.token, { product: "starter" }))).json()),
    );
    assert.ok(a.url && b.url);
    cleanup(expire(a.url));
    assert.equal(idOfUrl(a.url), idOfUrl(b.url));
    assert.equal(await statusOf(a.url), "open");
    const list = await stripe().checkout.sessions.list({ customer: (await customerOf(p.id))!, status: "open" });
    assert.equal(list.data.length, 1);
  });
});
