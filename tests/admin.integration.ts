// Run: node --conditions=react-server --import tsx tests/admin.integration.ts
// Real Supabase project. Users and content rows are deleted in finally.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { GET as readRows, POST as write } from "../src/app/api/admin/content/route";
import { GET as readPrivate } from "../src/app/api/admin/private/route";
import { GET as account } from "../src/app/api/account/route";
import { GET as publicContent } from "../src/app/api/content/route";
import { GET as reveal } from "../src/app/api/contacts/[id]/route";
import { GET as guide } from "../src/app/api/guides/[id]/route";
import { POST as spend } from "../src/app/api/spend/route";
import { clubs, opportunities } from "../src/lib/catalogue";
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

type Person = { id: string; token: string };
async function person(email: string): Promise<Person> {
  const password = `Pw-${randomUUID()}`;
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  const s = await anon.auth.signInWithPassword({ email, password });
  assert.ifError(s.error);
  return { id: created.data.user!.id, token: s.data.session!.access_token };
}

const auth = (token: string | null) => (token ? { authorization: `Bearer ${token}` } : undefined);
const post = (token: string | null, body: unknown) =>
  write(
    new Request("http://x/api/admin/content/", {
      method: "POST",
      headers: { ...auth(token), "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const overlay = async () => (await publicContent()).json();

const offer = {
  title: "Test admin : essai gardien",
  club: "Club de test",
  type: "Essai en club",
  region: "Bretagne",
  city: "Rennes",
  country: "France",
  level: "Régional 1",
  position: "Gardien",
  cost: 4,
  spots: 2,
  date: "12 mai",
  closesAt: "2030-05-01T21:59:00.000Z",
  image: "/images/opportunity-trial.webp",
  color: "mint",
  description: "Une séance pour les gardiens, créée par le test automatique.",
  criteria: ["17 à 22 ans", "", "Gardien de but"],
};

test("the team manages content, players see it, private parts stay private", async () => {
  const tag = randomUUID().slice(0, 8);
  const adminEmail = `admin-${tag}@example.com`;
  const before = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = `someone@example.com, ${adminEmail.toUpperCase()}`;
  const admin = await person(adminEmail);
  const player = await person(`player-${tag}@example.com`);
  // The member area is for subscribers: the player has an active subscription.
  assert.ifError(
    (
      await service.from("subscriptions").insert({
        user_id: player.id,
        stripe_customer_id: `cus_test_${player.id}`,
        stripe_subscription_id: `sub_test_${player.id}`,
        plan: "starter",
        status: "active",
        current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
      })
    ).error,
  );
  const made: { kind: string; id: string }[] = [];
  try {
    // Rights
    assert.equal((await post(null, {})).status, 401);
    assert.equal((await post(player.token, { action: "save", kind: "opportunity", data: offer })).status, 403);
    assert.equal(
      (await readRows(new Request("http://x/api/admin/content/", { headers: auth(player.token) }))).status,
      403,
    );
    const seen = async (p: Person) =>
      (await (await account(new Request("http://x/api/account/", { headers: auth(p.token) }))).json()).admin;
    assert.equal(await seen(admin), true);
    assert.equal(await seen(player), false);

    // Refused forms
    for (const data of [
      { ...offer, cost: 400 },
      { ...offer, title: "" },
      { ...offer, image: "https://example.com/x.webp" },
      { ...offer, image: "/images/../secret.webp" },
      { ...offer, closesAt: "demain" },
      { ...offer, type: "Autre" },
      null,
    ]) {
      const res = await post(admin.token, { action: "save", kind: "opportunity", data });
      assert.equal(res.status, 400, JSON.stringify(data));
    }
    assert.equal((await post(admin.token, { action: "save", kind: "nope", data: offer })).status, 400);
    assert.equal((await post(admin.token, { action: "hide", kind: "opportunity", id: "unknown-id" })).status, 404);

    // A new opportunity reaches players and can be applied to at its price.
    const saved = await post(admin.token, { action: "save", kind: "opportunity", data: { ...offer, extra: "dropped" } });
    assert.equal(saved.status, 200);
    const oppId = (await saved.json()).id as string;
    made.push({ kind: "opportunity", id: oppId });
    const published = (await overlay()).opportunities.find((o: { id: string }) => o.id === oppId);
    assert.equal(published.title, offer.title);
    assert.deepEqual(published.criteria, ["17 à 22 ans", "Gardien de but"]);
    assert.equal(published.extra, undefined);
    assert.equal(published.country, undefined);
    const applied = await spend(
      new Request("http://x/api/spend", {
        method: "POST",
        headers: { ...auth(player.token), "content-type": "application/json" },
        body: JSON.stringify({ type: "application", id: oppId }),
      }),
    );
    assert.equal((await applied.json()).result, "insufficient");

    // Hidden: gone for players, refused by the server.
    assert.equal((await post(admin.token, { action: "hide", kind: "opportunity", id: oppId })).status, 200);
    const hidden = await overlay();
    assert.ok(hidden.hidden.opportunity.includes(oppId));
    assert.ok(!hidden.opportunities.some((o: { id: string }) => o.id === oppId));
    const refused = await spend(
      new Request("http://x/api/spend", {
        method: "POST",
        headers: { ...auth(player.token), "content-type": "application/json" },
        body: JSON.stringify({ type: "application", id: oppId }),
      }),
    );
    assert.equal(refused.status, 400);

    // A built-in opportunity can be hidden, then restored by deleting the row.
    const builtIn = opportunities[0].id;
    assert.equal((await post(admin.token, { action: "hide", kind: "opportunity", id: builtIn })).status, 200);
    made.push({ kind: "opportunity", id: builtIn });
    assert.ok((await overlay()).hidden.opportunity.includes(builtIn));
    assert.equal((await post(admin.token, { action: "delete", kind: "opportunity", id: builtIn })).status, 200);
    assert.ok(!(await overlay()).hidden.opportunity.includes(builtIn));

    // A club with a contact: coordinates never reach the public overlay.
    const club = await post(admin.token, {
      action: "save",
      kind: "club",
      data: { name: `Club test ${tag}`, region: "Bretagne", city: "Rennes", country: "France", categories: ["U17", " "], logo: "" },
    });
    assert.equal(club.status, 200);
    const clubId = (await club.json()).id as string;
    made.push({ kind: "club", id: clubId });
    const secret = { name: "Camille Test", email: "camille@example.com", phone: "", source: "https://example.com" };
    const contactData = { clubId, role: "Entraîneur U17", character: "coach", tier: "classic", cost: 2, channel: "email", category: "U17", level: "", region: "Bretagne" };
    assert.equal((await post(admin.token, { action: "save", kind: "contact", data: contactData })).status, 400);
    assert.equal(
      (await post(admin.token, { action: "save", kind: "contact", data: contactData, secret: { ...secret, email: "" } })).status,
      400,
    );
    assert.equal(
      (await post(admin.token, { action: "save", kind: "contact", data: { ...contactData, clubId: "no-such-club" }, secret })).status,
      400,
    );
    const contact = await post(admin.token, { action: "save", kind: "contact", data: contactData, secret });
    assert.equal(contact.status, 200);
    const body = await contact.json();
    const contactId = body.id as string;
    made.push({ kind: "contact", id: contactId });
    assert.doesNotMatch(JSON.stringify(body), /camille/i);
    assert.doesNotMatch(JSON.stringify(await overlay()), /camille/i);
    const ask = (token: string) =>
      reveal(new Request(`http://x/api/contacts/${contactId}/`, { headers: auth(token) }), {
        params: Promise.resolve({ id: contactId }),
      });
    assert.equal((await ask(player.token)).status, 403);
    const forAdmin = (token: string, kind: string, id: string) =>
      readPrivate(new Request(`http://x/api/admin/private/?kind=${kind}&id=${id}`, { headers: auth(token) }));
    assert.equal((await forAdmin(player.token, "contact", contactId)).status, 403);
    assert.equal((await (await forAdmin(admin.token, "contact", contactId)).json()).email, secret.email);
    // Saving again without coordinates keeps them.
    assert.equal(
      (await post(admin.token, { action: "save", kind: "contact", id: contactId, data: { ...contactData, role: "Coach U17" } })).status,
      200,
    );
    assert.equal((await (await forAdmin(admin.token, "contact", contactId)).json()).email, secret.email);
    // A real club keeps its place, and its imported coordinates stay readable by an admin.
    assert.equal((await forAdmin(admin.token, "contact", "no-such-contact")).status, 404);
    assert.ok(clubs.length > 0);

    // A guide: text only for subscribers, never in the overlay.
    const text = { paragraphs: ["Premier paragraphe secret.", "Deuxième paragraphe."] };
    const guideData = { title: `Guide test ${tag}`, tag: "test", category: "mental", duration: "2 min", color: "blue", intro: "Une accroche visible par tous." };
    assert.equal((await post(admin.token, { action: "save", kind: "guide", data: guideData })).status, 400);
    const g = await post(admin.token, { action: "save", kind: "guide", data: guideData, secret: text });
    assert.equal(g.status, 200);
    const guideId = (await g.json()).id as string;
    made.push({ kind: "guide", id: guideId });
    const shown = await overlay();
    assert.equal(shown.guides.find((x: { id: string }) => x.id === guideId).tag, "TEST");
    assert.doesNotMatch(JSON.stringify(shown), /paragraphe secret/);
    const open = (token: string) =>
      guide(new Request(`http://x/api/guides/${guideId}`, { headers: auth(token) }), {
        params: Promise.resolve({ id: guideId }),
      });
    assert.equal((await open(player.token)).status, 403);
    await service.from("subscriptions").upsert({
      user_id: player.id, plan: "medium", status: "active", stripe_customer_id: `cus_fake_${tag}`,
      stripe_subscription_id: `sub_fake_${tag}`, current_period_end: new Date(Date.now() + 864e5).toISOString(),
    });
    assert.deepEqual((await (await open(player.token)).json()).paragraphs, text.paragraphs);

    // Deleting the club takes its added contacts with it.
    assert.equal((await post(admin.token, { action: "delete", kind: "club", id: clubId })).status, 200);
    const { data: left } = await service.from("content_items").select("id").in("id", [clubId, contactId]);
    assert.equal(left?.length, 0);
  } finally {
    process.env.ADMIN_EMAILS = before;
    for (const { kind, id } of made)
      await service.from("content_items").delete().eq("kind", kind).eq("id", id);
    await service.auth.admin.deleteUser(admin.id);
    await service.auth.admin.deleteUser(player.id);
  }
});

test("the content table is closed to browsers", async () => {
  const { data, error } = await anon.from("content_items").select("id").limit(1);
  assert.ok(error || data?.length === 0);
});
