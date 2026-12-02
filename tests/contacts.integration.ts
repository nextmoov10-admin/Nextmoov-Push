// Run: node --conditions=react-server --import tsx tests/contacts.integration.ts
// Real Supabase project, real imported catalogue. The player is deleted in finally.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { GET as reveal } from "../src/app/api/contacts/[id]/route";
import { POST as spend } from "../src/app/api/spend/route";
import { serverCatalogue } from "../src/lib/server/content";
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

const ask = (id: string, token: string | null) =>
  reveal(
    new Request(`http://x/api/contacts/${id}/`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
    { params: Promise.resolve({ id }) },
  );

test("coordinates are absent from the catalogue sent to the browser", () => {
  const text = readFileSync("src/lib/catalogue.generated.json", "utf8");
  assert.doesNotMatch(text, /@[a-z0-9-]+\.[a-z]{2,}/i);
  assert.doesNotMatch(text, /\b0[1-9](?:[ .-]?\d{2}){4}\b/);
  // Since 2026-12-01 no contact is built into the app: their public ids said too much about them.
  assert.equal(JSON.parse(text).contacts.length, 0);
});

test("coordinates are given only after the unlock, to that player only", async () => {
  // Every contact costs one Move in the real catalogue: any second contact stands for « another one ».
  // Two published contacts of the Réseau, read as the server serves them.
  const { contacts } = await serverCatalogue();
  const free = contacts.find((c) => c.cost === 0) ?? contacts[1];
  const paying = contacts.find((c) => c.cost > 0)!;
  const ids: string[] = [];
  const player = async () => {
    const email = `contacts-${randomUUID()}@example.com`;
    const password = `Pw-${randomUUID()}`;
    const made = await service.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(made.error);
    ids.push(made.data.user!.id);
    // The member area is for subscribers: the player has an active subscription.
    const sub = await service.from("subscriptions").insert({
      user_id: made.data.user!.id,
      stripe_customer_id: `cus_test_${made.data.user!.id}`,
      stripe_subscription_id: `sub_test_${made.data.user!.id}`,
      plan: "starter",
      status: "active",
      current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
    });
    assert.ifError(sub.error);
    const s = await anon.auth.signInWithPassword({ email, password });
    assert.ifError(s.error);
    return s.data.session!.access_token;
  };
  try {
    const token = await player();
    const other = await player();
    assert.equal((await ask(free.id, null)).status, 401);
    assert.equal((await ask(free.id, token)).status, 403);
    assert.equal((await ask(paying.id, token)).status, 403);
    assert.equal((await ask("inconnu", token)).status, 404);

    // One Move to spend: no contact is free any more.
    const ownId = ids[0];
    assert.ifError((await service.rpc("credit_moves", { p_user: ownId, p_amount: 2, p_kind: "pack", p_reference: `test:${randomUUID()}`, p_label: "Test" })).error);
    const bought = await spend(
      new Request("http://x/api/spend", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ type: "contact", id: free.id }),
      }),
    );
    assert.equal((await bought.json()).result, "ok");

    const answer = await ask(free.id, token);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("cache-control"), "no-store");
    const body = await answer.json();
    assert.ok(body.phone || body.email);
    assert.equal((await ask(free.id, other)).status, 403);
    assert.equal((await ask(paying.id, token)).status, 403);
  } finally {
    for (const id of ids) await service.auth.admin.deleteUser(id);
  }
});
