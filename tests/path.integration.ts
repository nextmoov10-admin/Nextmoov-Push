// Run: node --conditions=react-server --import tsx tests/path.integration.ts
// Real Supabase project and Stripe test mode. The account, its customer and its sessions are removed in finally.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { POST as checkout } from "../src/app/api/path/checkout/route";
import { GET as order, POST as access } from "../src/app/api/path/order/route";
import { clubs, contacts } from "../src/lib/catalogue";
import { grantChosenContact } from "../src/lib/server/path-orders";
import { loadTestEnv } from "./env";

loadTestEnv();
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const post = (body: unknown, ip: string) =>
  new Request("http://x/api/path/checkout/", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });

test("a subscription is ordered from an e-mail alone, and a parent can pay it", async () => {
  assert.ok(process.env.STRIPE_SECRET_KEY!.startsWith("sk_test_"));
  const tag = randomUUID().slice(0, 8);
  const ip = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const email = `parcours-${tag}@example.com`;
  const contact = contacts.find((c) => c.cost > 0)!;
  const club = clubs.find((c) => c.id === contact.clubId)!;
  const base = { email: email.toUpperCase(), firstName: "Kaïs", plan: "starter", club: club.id, contact: contact.id };
  let userId = "";
  try {
    assert.equal((await checkout(post({ ...base, email: "pas-une-adresse" }, ip))).status, 400);
    assert.equal((await checkout(post({ ...base, plan: "gratuit" }, ip))).status, 400);
    assert.equal((await checkout(post({ ...base, firstName: "", payer: "parent" }, ip))).status, 400);

    const first = await checkout(post({ ...base, payer: "parent" }, ip));
    assert.equal(first.status, 200);
    const { url, parent } = await first.json();
    assert.match(url, /^https:\/\/checkout\.stripe\.com\//);
    const id = new URL(parent).searchParams.get("s")!;
    const { data: row } = await service.from("path_orders").select("user_id").eq("email", email).single();
    userId = row!.user_id;
    const user = await service.auth.admin.getUserById(userId);
    assert.equal(user.data.user!.email, email);
    assert.equal(user.data.user!.email_confirmed_at ?? null, null);

    // The parent's page says who asks, for what and how much, and nothing private.
    const seen = await (await order(new Request(`http://x/api/path/order/?s=${id}`))).json();
    assert.deepEqual(
      { plan: seen.plan, firstName: seen.firstName, payer: seen.payer, state: seen.state, price: seen.priceCents, club: seen.club.name, role: seen.role },
      { plan: "starter", firstName: "Kaïs", payer: "parent", state: "open", price: 999, club: club.name, role: contact.role },
    );
    assert.equal(seen.url, url);
    assert.doesNotMatch(JSON.stringify(seen), new RegExp(email, "i"));
    assert.equal((await order(new Request("http://x/api/path/order/?s=cs_test_inconnueinconnueinconnue12"))).status, 404);
    assert.equal((await order(new Request("http://x/api/path/order/?s=../etc"))).status, 404);

    // The session carries what the webhook needs to credit the right player.
    const session = await stripe.checkout.sessions.retrieve(id);
    assert.equal(session.mode, "subscription");
    assert.equal(session.metadata!.user_id, userId);
    assert.equal(session.metadata!.product, "starter");
    // The parent's agreement is kept by Stripe with the session.
    assert.equal(session.metadata!.consent, "representant-legal");
    assert.match(session.custom_text!.submit!.message, /représentant légal de Kaïs/);

    // No access link before the payment.
    const early = await access(new Request("http://x/api/path/order/", { method: "POST", body: JSON.stringify({ s: id }) }));
    assert.equal(early.status, 409);

    // Coming back with another plan: same account, and the first page can no longer be paid.
    const second = await checkout(post({ ...base, plan: "medium" }, ip));
    assert.equal(second.status, 200);
    const again = new URL((await second.json()).parent).searchParams.get("s")!;
    assert.notEqual(again, id);
    assert.equal((await stripe.checkout.sessions.retrieve(id)).status, "expired");
    assert.equal((await stripe.checkout.sessions.retrieve(again)).metadata!.user_id, userId);
    const { count } = await service.from("path_orders").select("*", { count: "exact", head: true }).eq("email", email);
    assert.equal(count, 1);
    assert.equal((await (await order(new Request(`http://x/api/path/order/?s=${id}`))).json()).state, "expired");

    // Paid: the chosen contact is the player's, without a Move spent, however often it is asked.
    const paid = { ...(await stripe.checkout.sessions.retrieve(again)), status: "complete", payment_status: "paid" } as Stripe.Checkout.Session;
    await grantChosenContact({ ...paid, status: "open" } as Stripe.Checkout.Session);
    assert.equal((await service.from("purchases").select("id").eq("user_id", userId)).data!.length, 0);
    await grantChosenContact(paid);
    await grantChosenContact(paid);
    const { data: owned } = await service.from("purchases").select("item_type, item_id, moves").eq("user_id", userId);
    assert.deepEqual(owned, [{ item_type: "contact", item_id: contact.id, moves: 0 }]);
    const { data: balance } = await service.rpc("moves_balance", { p_user: userId });
    assert.equal(balance, 0);

    // An address that already has a usual account is sent to sign in.
    const taken = `deja-${tag}@example.com`;
    const other = await service.auth.admin.createUser({ email: taken, password: `Pw-${randomUUID()}`, email_confirm: true });
    try {
      assert.equal((await checkout(post({ ...base, email: taken }, ip))).status, 409);
    } finally {
      await service.auth.admin.deleteUser(other.data.user!.id);
    }
  } finally {
    if (userId) {
      const { data } = await service.from("stripe_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
      if (data?.stripe_customer_id) {
        const open = await stripe.checkout.sessions.list({ customer: data.stripe_customer_id, status: "open" });
        for (const s of open.data) await stripe.checkout.sessions.expire(s.id).catch(() => {});
        await stripe.customers.del(data.stripe_customer_id).catch(() => {});
      }
      await service.auth.admin.deleteUser(userId);
    }
  }
});
