// Run: node --conditions=react-server --import tsx tests/profile.integration.ts
// Real Supabase project. The account is removed in finally, and its profile with it.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { GET, PUT } from "../src/app/api/profile/route";
import { loadTestEnv } from "./env";

loadTestEnv();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

test("a signed-in player's profile is kept on the server, with its photo and its Vestiaire, and counted", async () => {
  const email = `profil-${randomUUID().slice(0, 8)}@example.com`;
  const password = randomUUID();
  let userId = "";
  try {
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(created.error);
    userId = created.data.user!.id;
    const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const signed = await anon.auth.signInWithPassword({ email, password });
    assert.ifError(signed.error);
    const auth = { authorization: `Bearer ${signed.data.session!.access_token}` };
    const call = (method: string, body?: unknown) =>
      new Request("http://x/api/profile/", { method, headers: { ...auth, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

    assert.equal((await GET(new Request("http://x/api/profile/"))).status, 401);
    assert.deepEqual(await (await GET(call("GET"))).json(), { profile: null, answers: {} });
    assert.equal((await PUT(call("PUT", { nothing: true }))).status, 400);

    const profile = { firstName: "Sam", position: "Milieu central", level: "Régional 2", region: "Occitanie", city: "Toulouse", age: "17", goal: "x".repeat(500), photo: "data:image/png;base64,AAAA", admin: true };
    assert.equal((await PUT(call("PUT", { profile, answers: { position: "Milieu", level: "Régional", goal: "Une division au-dessus", other: "no" } }))).status, 200);
    const read = (await (await GET(call("GET"))).json()) as { profile: Record<string, string>; answers: Record<string, string> };
    assert.equal(read.profile.firstName, "Sam");
    assert.equal(read.profile.goal.length, 120);
    // The portrait follows the player from one device to the other; nothing unknown is kept.
    assert.equal(read.profile.photo, "data:image/png;base64,AAAA");
    assert.equal("admin" in read.profile, false);
    // The Vestiaire too: what was read on one device is never erased by another.
    const { photo: _photo, ...noPhoto } = profile;
    assert.equal((await PUT(call("PUT", { profile: noPhoto, career: { xp: 200, guidesRead: ["message", "pas un guide !"], cardStyle: "carbon" } }))).status, 200);
    assert.equal((await PUT(call("PUT", { profile: noPhoto, career: { xp: 100, guidesRead: ["essai"], cardStyle: "volt" } }))).status, 200);
    const synced = (await (await GET(call("GET"))).json()) as { profile: { photo: string; career: { xp: number; guidesRead: string[]; cardStyle: string } } };
    assert.equal(synced.profile.photo, "data:image/png;base64,AAAA", "a save without the photo keeps it");
    assert.deepEqual(synced.profile.career, { xp: 200, guidesRead: ["message", "essai"], cardStyle: "volt" });
    // An empty photo is a removal; a photo that is not an image is ignored.
    assert.equal((await PUT(call("PUT", { profile: { ...noPhoto, photo: "" } }))).status, 200);
    assert.equal("photo" in (await (await GET(call("GET"))).json()).profile, false);
    assert.equal((await PUT(call("PUT", { profile: { ...noPhoto, photo: "javascript:alert(1)" } }))).status, 200);
    assert.equal("photo" in (await (await GET(call("GET"))).json()).profile, false);
    assert.deepEqual(read.answers, { position: "Milieu", level: "Régional", goal: "Une division au-dessus" });
    const row = await service.from("player_profiles").select("position, level, region, city, age").eq("user_id", userId).single();
    assert.deepEqual(row.data, { position: "Milieu central", level: "Régional 2", region: "Occitanie", city: "Toulouse", age: 17 });
    // A later save without answers keeps the ones already given.
    assert.equal((await PUT(call("PUT", { profile: { ...profile, age: "abc" } }))).status, 200);
    const kept = await service.from("player_profiles").select("age, answers").eq("user_id", userId).single();
    assert.equal(kept.data!.age, null);
    assert.equal((kept.data!.answers as Record<string, string>).goal, "Une division au-dessus");
  } finally {
    if (userId) await service.auth.admin.deleteUser(userId);
  }
});
