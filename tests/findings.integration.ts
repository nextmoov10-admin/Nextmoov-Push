// Run: node --conditions=react-server --import tsx tests/findings.integration.ts
// Real Supabase project. The club, its findings, its content and the users are deleted in finally.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { GET as list, POST as ingest } from "../src/app/api/ingest/route";
import { GET as readQueue, POST as review } from "../src/app/api/admin/findings/route";
import { GET as publicContent } from "../src/app/api/content/route";
import { GET as reveal } from "../src/app/api/contacts/[id]/route";
import { loadTestEnv } from "./env";

loadTestEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);

const bot = (method: string, body?: unknown, token = process.env.SCRAPER_TOKEN) =>
  new Request("http://x/api/ingest/", {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test("the scraper proposes, an admin decides, players only see what was approved", async () => {
  const tag = randomUUID().slice(0, 8);
  const key = `club-test-${tag}`;
  const email = `admin-${tag}@example.com`;
  const password = `Pw-${randomUUID()}`;
  const before = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = email;
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  const session = await anon.auth.signInWithPassword({ email, password });
  const token = session.data.session!.access_token;
  // The page asks for what it shows: here the clubs of this test, read without the list kept in memory.
  const admin = (body?: Record<string, unknown>) =>
    new Request(`http://x/api/admin/findings/${body ? "" : `?q=${tag}&limit=50&fresh=1`}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body ? JSON.stringify({ ...body, view: { bucket: "all", q: tag, limit: 50 } }) : undefined,
    });
  const overlay = async () => (await publicContent()).json();
  try {
    // Only the scraper's token opens the entry.
    assert.equal((await ingest(bot("POST", {}, "wrong-token-wrong-token-wrong-token-wrong"))).status, 401);
    assert.equal((await list(bot("GET", undefined, ""))).status, 401);
    assert.equal((await ingest(bot("POST", { club: { name: "Sans site" } }))).status, 400);
    assert.equal(
      (await ingest(bot("POST", { club: { key, name: `Club Test ${tag}`, site: "http://127.0.0.1/" } }))).status,
      400,
    );

    const phone = "06 39 98 " + String(10 + Math.floor(Math.random() * 89)) + " 11";
    const first = await ingest(
      bot("POST", {
        club: { key, name: `Club Test ${tag}`, region: "Bretagne", site: "https://club-test.example.org/" },
        crawl: { status: "ok", pages: 3, platform: "wordpress", logo_url: "ftp://nope/logo.png", note: "" },
        findings: [
          // Read by a model, as everything in the queue to check is: an unread finding waits apart.
          { kind: "phone", value: phone.replace(/ /g, ""), person_name: "Paul Durand", role_raw: "Entraîneur U17", source_url: "https://club-test.example.org/staff", methods: ["tel_mailto", "evil", "ia"], score: 3 },
          { kind: "email", value: `Tresorier-${tag}@Club-Test.example.org`, role_raw: "Trésorier", source_url: "https://club-test.example.org/bureau", methods: ["regex", "ia"], score: 0.4 },
          { kind: "phone", value: "12345", source_url: "https://club-test.example.org/" },
          { kind: "email", value: "pas-une-adresse", source_url: "https://club-test.example.org/" },
          { kind: "phone", value: "0639980099", source_url: "javascript:alert(1)" },
        ],
      }),
    );
    assert.deepEqual(await first.json(), { club: key, added: 2, skipped: 3 });
    // An announcement is queued once, however often the site is visited.
    const offer = { title: `Journée de détection U17 ${tag}`, excerpt: "Pour les joueurs nés en 2010.", date_text: "14 juin 2027", source_url: "https://club-test.example.org/detection" };
    const announced = await ingest(bot("POST", { club: { key }, offers: [offer, { title: "x", source_url: "https://club-test.example.org/" }] }));
    assert.equal((await announced.json()).announced, 1);
    assert.equal((await (await ingest(bot("POST", { club: { key }, offers: [offer] }))).json()).announced, 0);
    assert.ok((await (await list(bot("GET"))).json()).clubs.some((c: { club_key: string }) => c.club_key === key));

    // Nothing is public yet, and players cannot read the queue.
    assert.doesNotMatch(JSON.stringify(await overlay()), new RegExp(key));
    const { data: leaked } = await anon.from("contact_findings").select("id").limit(1);
    assert.equal(leaked?.length ?? 0, 0);

    const queue = await (await readQueue(admin())).json();
    const mine = queue.findings.filter((f: { club_key: string }) => f.club_key === key);
    assert.equal(mine.length, 2);
    const call = mine.find((f: { kind: string }) => f.kind === "phone");
    assert.equal(call.value, phone);
    assert.equal(call.mobile, true);
    assert.deepEqual(call.methods, ["tel_mailto", "ia"]);
    assert.equal(call.score, 1);
    const club = queue.clubs.find((c: { club_key: string }) => c.club_key === key);
    assert.equal(club.inCatalogue, false);
    assert.equal(club.logo_url, null);

    const waiting = queue.offers.filter((o: { club_key: string }) => o.club_key === key);
    assert.equal(waiting.length, 1);
    assert.equal(waiting[0].date_text, "14 juin 2027");
    assert.doesNotMatch(JSON.stringify(await overlay()), /Journée de détection U17/);
    const ignored = await (await review(admin({ action: "offer-ignore", id: waiting[0].id }))).json();
    assert.equal(ignored.offers.filter((o: { club_key: string }) => o.club_key === key).length, 0);

    // An off-topic role cannot be approved; a coach's mobile becomes a 3-Move premium contact.
    const treasurer = mine.find((f: { kind: string }) => f.kind === "email");
    assert.equal((await review(admin({ action: "approve", id: treasurer.id, role: "Trésorier" }))).status, 400);
    // A batch goes through the same rule, one finding at a time: the treasurer is left aside.
    const left = await (await review(admin({ action: "approve-many", ids: [treasurer.id] }))).json();
    assert.deepEqual(left.batch, { done: 0, skipped: 1 });
    assert.doesNotMatch(JSON.stringify(await overlay()), new RegExp(key));
    const cleared = await (await review(admin({ action: "reject-many", ids: [treasurer.id] }))).json();
    assert.deepEqual(cleared.batch, { done: 1, skipped: 0 });
    assert.ok(!cleared.findings.some((f: { id: string }) => f.id === treasurer.id));
    // The coach goes online through a batch, with the function and the name the engine read.
    const approved = await review(admin({ action: "approve-many", ids: [call.id] }));
    assert.equal(approved.status, 200);
    assert.deepEqual((await approved.json()).batch, { done: 1, skipped: 0 });
    const shown = await overlay();
    assert.ok(shown.clubs.some((c: { id: string; name: string }) => c.id === key && c.name === `Club Test ${tag}`));
    const contact = shown.contacts.find((c: { clubId: string }) => c.clubId === key);
    assert.deepEqual(
      { role: contact.role, tier: contact.tier, cost: contact.cost, channel: contact.channel, category: contact.category, character: contact.character },
      { role: "Entraîneur U17", tier: "premium", cost: 3, channel: "phone", category: "U17", character: "coach" },
    );
    assert.doesNotMatch(JSON.stringify(shown), /Paul Durand|06 39 98/);
    // The coordinates stay behind the purchase.
    const locked = await reveal(new Request(`http://x/api/contacts/${contact.id}/`, { headers: { authorization: `Bearer ${token}` } }), {
      params: Promise.resolve({ id: contact.id }),
    });
    assert.equal(locked.status, 403);
    const { data: kept } = await service.from("content_items").select("private").eq("id", contact.id).single();
    assert.deepEqual(kept!.private, { name: "Paul Durand", email: "", phone, source: "https://club-test.example.org/staff" });

    // A later visit proposes neither the published number nor the rejected address again.
    const again = await ingest(
      bot("POST", {
        club: { key },
        crawl: { status: "ok", pages: 3 },
        findings: [
          { kind: "phone", value: phone, source_url: "https://club-test.example.org/staff", methods: ["regex"] },
          { kind: "email", value: `tresorier-${tag}@club-test.example.org`, source_url: "https://club-test.example.org/bureau", methods: ["regex"] },
        ],
      }),
    );
    assert.deepEqual(await again.json(), { club: key, added: 0, skipped: 1 });
    const after = await (await readQueue(admin())).json();
    assert.equal(after.findings.filter((f: { club_key: string }) => f.club_key === key).length, 0);
    assert.equal(after.clubs.find((c: { club_key: string }) => c.club_key === key).inCatalogue, true);

    // The site stops showing the published number: after two readable visits the team is asked.
    const listed = (await (await list(bot("GET"))).json()).clubs.find((c: { club_key: string }) => c.club_key === key);
    assert.deepEqual({ visits: listed.visits, published: listed.published, offers: listed.offers }, { visits: 2, published: true, offers: true });
    const without = () => ingest(bot("POST", { club: { key }, crawl: { status: "ok", pages: 5 }, findings: [] }));
    await without();
    // A visit that read almost nothing proves nothing.
    await ingest(bot("POST", { club: { key }, crawl: { status: "ok", pages: 1 }, findings: [] }));
    const once = await (await readQueue(admin())).json();
    assert.equal(once.gone.filter((f: { club_key: string }) => f.club_key === key).length, 0);
    await without();
    const twice = await (await readQueue(admin())).json();
    const gone = twice.gone.filter((f: { club_key: string }) => f.club_key === key);
    assert.deepEqual(gone.map((f: { id: string; missed: number }) => [f.id, f.missed]), [[call.id, 2]]);
    // Seen again, it is no longer in doubt.
    await ingest(bot("POST", { club: { key }, crawl: { status: "ok", pages: 5 }, findings: [{ kind: "phone", value: phone, source_url: "https://club-test.example.org/staff", methods: ["regex"] }] }));
    assert.equal((await (await readQueue(admin())).json()).gone.filter((f: { club_key: string }) => f.club_key === key).length, 0);
    await without();
    await without();
    assert.equal((await review(admin({ action: "keep", id: call.id }))).status, 200);
    assert.ok((await overlay()).contacts.some((c: { clubId: string }) => c.clubId === key));
    await without();
    await without();
    const retired = await (await review(admin({ action: "retire", id: call.id }))).json();
    assert.equal(retired.gone.filter((f: { club_key: string }) => f.club_key === key).length, 0);
    assert.ok(!(await overlay()).contacts.some((c: { clubId: string }) => c.clubId === key));

    // Clubs found by an open source join the list once; a known site or a known name is not doubled.
    const found = (over: Record<string, unknown> = {}) => ({
      name: `Club Test ${tag} Bis`, site: `https://bis-${tag}.example.org/`, city: "Rennes", region: "Bretagne", country: "France", origin: "wikidata", ...over,
    });
    const batch = await ingest(
      bot("POST", {
        discovered: [
          found(),
          found({ name: "Autre nom, même site" }),
          found({ name: `Club Test ${tag}`, site: "https://www.club-test.example.org/accueil" }),
          found({ name: "Pays inconnu", site: `https://x-${tag}.example.org/`, country: "Atlantide" }),
          found({ name: `Club Test ${tag} Ter`, site: "https://www.openstreetmap.org/node/1", listed: true, origin: "osm", country: "Espagne",
            findings: [
              { kind: "phone", value: "+34 612 34 56 " + tag.replace(/\D/g, "7").slice(0, 2).padEnd(2, "7"), mobile: true, role_raw: "club", source_url: "https://www.openstreetmap.org/node/1", methods: ["osm"], score: 0.5 },
              { kind: "phone", value: "+34 912 34 56 " + tag.replace(/\D/g, "7").slice(0, 2).padEnd(2, "7"), role_raw: "club", source_url: "https://www.openstreetmap.org/node/1", methods: ["osm"], score: 0.5 },
            ] }),
        ],
      }),
    );
    // Only the mobile number counts: the landline given with it is dropped (2026-12-01).
    assert.deepEqual(await batch.json(), { added: 2, contacts: 1 });
    const listing = await (await list(bot("GET"))).json();
    assert.deepEqual(listing.countries, (await service.from("scraper_settings").select("value").eq("key", "countries").single()).data!.value);
    const bis = listing.clubs.find((c: { club_key: string }) => c.club_key === `${key}-bis`);
    assert.equal(bis.status, "queued");
    // A club without a site of its own is not something to visit.
    assert.ok(!listing.clubs.some((c: { club_key: string }) => c.club_key === `${key}-ter`));
    // Given by an open source, never read by a model: it waits under « Pas encore relus ».
    const unread = new Request(`http://x/api/admin/findings/?q=${tag}&limit=50&fresh=1&bucket=unread`, { headers: { authorization: `Bearer ${token}` } });
    assert.ok(!(await (await readQueue(admin())).json()).findings.some((f: { club_key: string }) => f.club_key === `${key}-ter`));
    const abroad = (await (await readQueue(unread)).json()).findings.find((f: { club_key: string }) => f.club_key === `${key}-ter`);
    assert.match(abroad.value, /^\+346123456\d\d$/);
    assert.equal(abroad.mobile, true);
    assert.equal((await review(admin({ action: "set-countries", countries: ["Atlantide"] }))).status, 400);

    // A site typed by the team is queued for the next visit.
    assert.equal((await review(admin({ action: "add-site", name: `Club Test ${tag}`, region: "Bretagne", site: "notaurl" }))).status, 400);
  } finally {
    process.env.ADMIN_EMAILS = before;
    await service.from("content_items").delete().like("id", `${key}%`);
    await service.from("scraped_clubs").delete().like("club_key", `${key}%`);
    await service.auth.admin.deleteUser(created.data.user!.id);
  }
});
