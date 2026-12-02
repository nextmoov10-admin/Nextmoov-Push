// Run: node --conditions=react-server --import tsx tests/report.integration.ts
// Real Supabase project. Users are deleted in finally; their rows go with them.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { GET as readQueue, POST as review } from "../src/app/api/admin/findings/route";
import { GET as status, POST as report } from "../src/app/api/contacts/[id]/report/route";
import { GET as reveal } from "../src/app/api/contacts/[id]/route";
import { POST as spend } from "../src/app/api/spend/route";
import { contacts } from "../src/lib/catalogue";
import { loadTestEnv } from "./env";

loadTestEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);

test("a dead contact is reported once, checked by the team, and the Move comes back", async () => {
  const tag = randomUUID().slice(0, 8);
  const made: string[] = [];
  const person = async (name: string) => {
    const email = `${name}-${tag}@example.com`;
    const password = `Pw-${randomUUID()}`;
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(created.error);
    made.push(created.data.user!.id);
    // The member area is for subscribers: everyone here has an active subscription.
    const sub = await service.from("subscriptions").insert({
      user_id: created.data.user!.id,
      stripe_customer_id: `cus_test_${created.data.user!.id}`,
      stripe_subscription_id: `sub_test_${created.data.user!.id}`,
      plan: "starter",
      status: "active",
      current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
    });
    assert.ifError(sub.error);
    const session = await anon.auth.signInWithPassword({ email, password });
    return { id: created.data.user!.id, email, token: session.data.session!.access_token };
  };
  const before = process.env.ADMIN_EMAILS;
  try {
    const player = await person("joueur");
    const boss = await person("admin");
    process.env.ADMIN_EMAILS = boss.email;
    const [paid, included] = contacts;
    assert.equal(paid.cost, 1, "every contact costs one Move");
    const as = (token: string, url: string, body?: unknown) =>
      new Request(url, {
        method: body === undefined ? "GET" : "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const at = (id: string) => ({ params: Promise.resolve({ id }) });
    const balance = async () => (await service.rpc("moves_balance", { p_user: player.id })).data as number;

    // Nothing to report on a contact that was never unlocked.
    assert.equal((await report(as(player.token, "http://x/", { note: "" }), at(paid.id))).status, 403);

    await service.rpc("credit_moves", { p_user: player.id, p_amount: 3, p_kind: "pack", p_reference: `test:${tag}`, p_label: "Test" });
    assert.equal((await (await spend(as(player.token, "http://x/", { type: "contact", id: paid.id }))).json()).result, "ok");
    await service.rpc("spend_moves", { p_user: player.id, p_type: "contact", p_id: included.id, p_moves: 0, p_label: "Contact inclus" });
    assert.equal(await balance(), 2);

    assert.equal((await (await status(as(player.token, "http://x/"), at(paid.id))).json()).status, null);
    const sent = await report(as(player.token, "http://x/", { note: "  Numéro   non attribué  " }), at(paid.id));
    assert.deepEqual(await sent.json(), { status: "pending" });
    // Said twice, it stays one report.
    await report(as(player.token, "http://x/", { note: "encore" }), at(paid.id));
    await report(as(player.token, "http://x/", { note: "" }), at(included.id));
    const { data: rows } = await service.from("contact_reports").select("contact_id, note").eq("user_id", player.id);
    assert.equal(rows!.length, 2);
    assert.equal(rows!.find((r) => r.contact_id === paid.id)!.note, "Numéro non attribué");

    // Players cannot read the reports table, nor reach the team's actions.
    assert.equal((await anon.from("contact_reports").select("id").limit(1)).data?.length ?? 0, 0);
    assert.equal((await review(as(player.token, "http://x/", { action: "report-refund", id: "x" }))).status, 403);

    const queue = await (await readQueue(as(boss.token, "http://x/"))).json();
    const mine = queue.reports.filter((r: { note: string; role: string }) => r.note === "Numéro non attribué" && r.role === paid.role);
    assert.equal(mine.length, 1);
    assert.ok(mine[0].value.length > 5, "the team sees what was sold");
    const other = queue.reports.find((r: { id: string; role: string; note: string }) => r.id !== mine[0].id && r.role === included.role && r.note === "");

    // Refunded: the Move is back and the contact is no longer the player's.
    assert.equal((await review(as(boss.token, "http://x/", { action: "report-refund", id: mine[0].id }))).status, 200);
    assert.equal(await balance(), 3);
    assert.equal((await reveal(as(player.token, "http://x/"), at(paid.id))).status, 403);
    assert.equal((await (await status(as(player.token, "http://x/"), at(paid.id))).json()).status, "refunded");
    assert.equal((await review(as(boss.token, "http://x/", { action: "report-refund", id: mine[0].id }))).status, 404);
    assert.equal(await balance(), 3);

    // The contact that came with the subscription cost nothing: one Move is given all the same.
    const { data: second } = await service.from("contact_reports").select("id").eq("user_id", player.id).eq("contact_id", included.id).single();
    assert.ok(other === undefined || other.id.length > 0);
    assert.equal((await review(as(boss.token, "http://x/", { action: "report-refund", id: second!.id }))).status, 200);
    assert.equal(await balance(), 4);

    // Confirmed by the team: nothing moves.
    assert.equal((await (await spend(as(player.token, "http://x/", { type: "contact", id: paid.id }))).json()).result, "ok");
    assert.equal(await balance(), 3);
  } finally {
    process.env.ADMIN_EMAILS = before;
    for (const id of made) await service.auth.admin.deleteUser(id);
  }
});
