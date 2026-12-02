// Run: node --conditions=react-server --import tsx tests/removal.integration.ts
// Real Supabase project. The account and the contact are removed in finally; the hash of the
// made-up number stays in the exclusion list, which is append-only by design.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { optedOut, readCoordinate, removeCoordinate } from "../src/lib/server/removals";
import { loadTestEnv } from "./env";

loadTestEnv();
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

test("a removal hides the contact, erases its coordinates, refunds its owners and bars it for good", async () => {
  const tag = randomUUID().slice(0, 8);
  const id = `essai-retrait-${tag}`;
  // A made-up mobile, written the way a club site would.
  const digits = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
  const typed = `06 99 ${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4)}`;
  let userId = "";
  try {
    assert.equal(readCoordinate("pas un numéro"), null);
    assert.deepEqual(readCoordinate(" Coach@Club.FR "), { kind: "email", value: "coach@club.fr" });
    const coordinate = readCoordinate(typed);
    assert.ok(coordinate && coordinate.kind === "phone");
    assert.equal(await optedOut(coordinate.value), false);

    const created = await service.auth.admin.createUser({ email: `retrait-${tag}@example.com`, email_confirm: true });
    assert.ifError(created.error);
    userId = created.data.user!.id;
    const saved = await service.from("content_items").insert({
      kind: "contact",
      id,
      data: { id, role: "Responsable U17", clubId: "essai" },
      private: { name: "Personne d’essai", phone: coordinate.value, email: "", source: "https://example.com/staff" },
    });
    assert.ifError(saved.error);
    assert.ifError(
      (await service.rpc("credit_moves", { p_user: userId, p_amount: 3, p_kind: "pack", p_reference: `essai:${tag}`, p_label: "Essai" })).error,
    );
    const spent = await service.rpc("spend_moves", { p_user: userId, p_type: "contact", p_id: id, p_moves: 1, p_label: "Contact d’essai" });
    assert.ifError(spent.error);
    assert.equal((await service.rpc("moves_balance", { p_user: userId })).data, 2);

    assert.equal(await removeCoordinate(coordinate, "admin", null), 1);

    const row = await service.from("content_items").select("hidden, private, data").eq("kind", "contact").eq("id", id).single();
    assert.equal(row.data!.hidden, true);
    assert.equal(row.data!.private, null);
    assert.deepEqual(row.data!.data, {});
    const owned = await service.from("purchases").select("id").eq("user_id", userId).eq("item_id", id);
    assert.equal(owned.data!.length, 0);
    assert.equal((await service.rpc("moves_balance", { p_user: userId })).data, 3);
    assert.equal(await optedOut(coordinate.value), true);
    // Asking twice changes nothing more.
    assert.equal(await removeCoordinate(coordinate, "admin", null), 0);
    assert.equal((await service.rpc("moves_balance", { p_user: userId })).data, 3);
  } finally {
    await service.from("content_items").delete().eq("kind", "contact").eq("id", id);
    if (userId) await service.auth.admin.deleteUser(userId);
  }
});
