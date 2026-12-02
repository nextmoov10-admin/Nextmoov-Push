// Runs against the real Supabase project. Creates two throwaway accounts and always removes them.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadTestEnv } from "./env";

loadTestEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false },
};
const service = createClient(url, serviceKey, clientOptions);
const anon = createClient(url, publishableKey, clientOptions);

const TEST_EMAIL_PREFIX = "moves-integration-";
const PERMISSION_DENIED = "42501";

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await service.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.code} ${error.message}`);
  return data;
}
const credit = (
  user: string,
  amount: number,
  kind: string,
  reference: string,
) =>
  rpc("credit_moves", {
    p_user: user,
    p_amount: amount,
    p_kind: kind,
    p_reference: reference,
    p_label: "Test",
  });
const spend = (user: string, type: string, id: string, moves: number) =>
  rpc("spend_moves", {
    p_user: user,
    p_type: type,
    p_id: id,
    p_moves: moves,
    p_label: "Test",
  });
const refund = (user: string, type: string, id: string, reference: string) =>
  rpc("refund_purchase", {
    p_user: user,
    p_type: type,
    p_id: id,
    p_reference: reference,
  });
const balance = (user: string) => rpc("moves_balance", { p_user: user });

async function countTestUsers() {
  let count = 0;
  for (let page = 1; ; page += 1) {
    const { data, error } = await service.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) throw error;
    count += data.users.filter((user) =>
      user.email?.startsWith(TEST_EMAIL_PREFIX),
    ).length;
    if (data.users.length < 200) return count;
  }
}

test("Moves ledger", async (t) => {
  const createdUsers: string[] = [];
  const clients = new Map<string, SupabaseClient>();
  const asUser = (user: string) => clients.get(user)!;

  async function createPlayer() {
    const email = `${TEST_EMAIL_PREFIX}${randomUUID()}@example.com`;
    const password = randomUUID();
    const { data, error } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    createdUsers.push(data.user.id);
    const client = createClient(url, publishableKey, clientOptions);
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
    clients.set(data.user.id, client);
    return data.user.id;
  }

  try {
    const a = await createPlayer();
    const b = await createPlayer();

    await t.test("credits once per reference", async () => {
      assert.equal(await credit(a, 10, "pack", "ref-1"), true);
      assert.equal(await credit(a, 10, "pack", "ref-1"), false);
      assert.equal(await balance(a), 10);
    });

    await t.test("spends once under concurrency", async () => {
      const results = await Promise.all([
        spend(a, "contact", "c1", 4),
        spend(a, "contact", "c1", 4),
      ]);
      assert.deepEqual(results.sort(), ["duplicate", "ok"]);
      assert.equal(await balance(a), 6);
    });

    await t.test("never overspends under concurrency", async () => {
      const race = await Promise.all([
        spend(a, "contact", "c2", 4),
        spend(a, "contact", "c3", 4),
      ]);
      assert.deepEqual(race.sort(), ["insufficient", "ok"]);
      assert.equal(await balance(a), 2);
      assert.equal(await spend(a, "application", "o1", 3), "insufficient");
      assert.equal(await balance(a), 2);
    });

    await t.test("writes ledger and purchase together", async () => {
      const ledger = await asUser(a)
        .from("moves_ledger")
        .select("amount, kind, label");
      assert.equal(ledger.error, null);
      assert.equal(ledger.data?.length, 3);
      assert.equal(ledger.data?.filter((row) => row.amount === -4).length, 2);
      const purchases = await asUser(a)
        .from("purchases")
        .select("item_type, item_id, moves");
      assert.equal(purchases.error, null);
      assert.equal(purchases.data?.length, 2);
    });

    await t.test("records a free item without debit", async () => {
      assert.equal(await spend(a, "contact", "free", 0), "ok");
      assert.equal(await spend(a, "contact", "free", 0), "duplicate");
      assert.equal(await balance(a), 2);
    });

    await t.test("rejects invalid amounts and types", async () => {
      await assert.rejects(spend(a, "contact", "neg", -5));
      await assert.rejects(spend(a, "guide", "g1", 1));
      await assert.rejects(credit(a, 0, "pack", "ref-zero"));
      await assert.rejects(credit(a, -5, "pack", "ref-negative"));
      await assert.rejects(credit(a, 5, "contact", "ref-kind"));
      await assert.rejects(credit(a, 5, "unknown", "ref-unknown"));
      assert.equal(await balance(a), 2);
    });

    await t.test("each player only reads their own rows", async () => {
      assert.equal(
        (await asUser(b).from("moves_ledger").select()).data?.length,
        0,
      );
      assert.equal(
        (await asUser(b).from("purchases").select()).data?.length,
        0,
      );
      assert.equal(
        (await asUser(a).rpc("moves_balance", { p_user: a })).data,
        2,
      );
      assert.equal(
        (await asUser(b).rpc("moves_balance", { p_user: a })).data,
        0,
      );
      const anonymous = await anon.rpc("moves_balance", { p_user: a });
      assert.equal(anonymous.error?.code, PERMISSION_DENIED);
      for (const table of [
        "moves_ledger",
        "purchases",
        "subscriptions",
        "stripe_customers",
      ]) {
        const denied = await anon.from(table).select();
        assert.equal(denied.error?.code, PERMISSION_DENIED, table);
      }
    });

    await t.test("nobody writes the ledger or purchases directly", async () => {
      for (const client of [asUser(a), anon, service]) {
        for (const [table, row] of [
          ["moves_ledger", { amount: 999 }],
          ["purchases", { moves: 999 }],
        ] as const) {
          const inserted = await client
            .from(table)
            .insert({ user_id: a, ...row });
          assert.equal(inserted.error?.code, PERMISSION_DENIED, table);
          const updated = await client.from(table).update(row).eq("user_id", a);
          assert.equal(updated.error?.code, PERMISSION_DENIED, table);
          const deleted = await client.from(table).delete().eq("user_id", a);
          assert.equal(deleted.error?.code, PERMISSION_DENIED, table);
        }
      }
      assert.equal(await balance(a), 2);
    });

    await t.test("players cannot call credit, spend or refund", async () => {
      const calls = [
        [
          "credit_moves",
          {
            p_user: a,
            p_amount: 999,
            p_kind: "pack",
            p_reference: "ref-browser",
            p_label: "Test",
          },
        ],
        [
          "spend_moves",
          {
            p_user: b,
            p_type: "contact",
            p_id: "c1",
            p_moves: 0,
            p_label: "Test",
          },
        ],
        [
          "refund_purchase",
          { p_user: a, p_type: "contact", p_id: "c1", p_reference: "ref-x" },
        ],
      ] as const;
      for (const client of [asUser(a), anon]) {
        for (const [name, args] of calls) {
          const denied = await client.rpc(name, args);
          assert.equal(denied.error?.code, PERMISSION_DENIED, name);
        }
      }
      assert.equal(await balance(a), 2);
    });

    let winningReference = "";
    await t.test("refunds a purchase once", async () => {
      const results = await Promise.all([
        refund(a, "contact", "c1", "refund-1"),
        refund(a, "contact", "c1", "refund-2"),
      ]);
      assert.deepEqual([...results].sort(), [false, true]);
      winningReference = results[0] ? "refund-1" : "refund-2";
      assert.equal(await balance(a), 6);
      assert.equal(await refund(a, "contact", "c1", winningReference), false);
      assert.equal(await refund(a, "contact", "unknown", "refund-3"), false);
      assert.equal(await balance(a), 6);
      const owned = await asUser(a)
        .from("purchases")
        .select("item_id")
        .eq("item_id", "c1");
      assert.equal(owned.data?.length, 0);
    });

    await t.test("a refunded item can be bought again", async () => {
      assert.equal(await spend(a, "contact", "c1", 4), "ok");
      assert.equal(await balance(a), 2);
      assert.equal(await refund(a, "contact", "c1", winningReference), false);
      assert.equal(await refund(a, "contact", "c1", "refund-4"), true);
      assert.equal(await balance(a), 6);
    });

    await t.test("subscription tables are read-only for players", async () => {
      const customer = await service.from("stripe_customers").insert({
        user_id: a,
        stripe_customer_id: `cus_${a}`,
      });
      assert.equal(customer.error, null);
      const subscription = await service.from("subscriptions").upsert({
        user_id: a,
        stripe_customer_id: `cus_${a}`,
        stripe_subscription_id: `sub_${a}`,
        plan: "medium",
        status: "active",
        current_period_end: new Date().toISOString(),
        cancel_at_period_end: false,
      });
      assert.equal(subscription.error, null);
      for (const table of ["subscriptions", "stripe_customers"]) {
        assert.equal(
          (await asUser(a).from(table).select()).data?.length,
          1,
          table,
        );
        assert.equal(
          (await asUser(b).from(table).select()).data?.length,
          0,
          table,
        );
        const updated = await asUser(a)
          .from(table)
          .update({ stripe_customer_id: "cus_forged" })
          .eq("user_id", a);
        assert.equal(updated.error?.code, PERMISSION_DENIED, table);
        const inserted = await asUser(b)
          .from(table)
          .insert({ user_id: b, stripe_customer_id: "cus_forged" });
        assert.equal(inserted.error?.code, PERMISSION_DENIED, table);
      }
    });
  } finally {
    const failures: unknown[] = [];
    for (const user of createdUsers) {
      const { error } = await service.auth.admin.deleteUser(user);
      if (error) failures.push(error);
    }
    if (failures.length > 0) {
      throw new AggregateError(failures, "Test users were not removed");
    }
    assert.equal(await countTestUsers(), 0, "test users remain");
  }
});
