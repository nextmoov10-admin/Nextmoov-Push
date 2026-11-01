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
import { getStripe } from "../src/lib/server/stripe";
import { packs, plans } from "../src/lib/plans";

process.loadEnvFile(".env.local");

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
    assert.equal(s.success_url, `${site}/?paiement=ok#dashboard`);
    assert.equal(s.cancel_url, `${site}/?paiement=annule#dashboard`);
    // The subscription only exists once paid: its metadata is on the session's setup.
    assert.equal(s.customer, await customerOf(p.id));
  });
});

test("pack session: amount, payment intent metadata", async () => {
  await withPlayer(async (p, cleanup) => {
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
      cancelAtPeriodEnd: false, ledger: [], purchases: [],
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
      const res = await checkout(post("/api/checkout", p.token, { product: "pack_10" }));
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
    const first = await (await checkout(post("/api/checkout", p.token, { product: "pack_10" }))).json();
    cleanup(expire(first.url));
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
