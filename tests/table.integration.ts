// Run: node --conditions=react-server --import tsx tests/table.integration.ts
// Real Supabase project. The club, its findings, its contacts and the user are deleted in finally.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { GET as readTable, POST as writeTable } from "../src/app/api/admin/table/route";
import { parseCsv } from "../src/lib/sheet-csv";
import { loadTestEnv } from "./env";

loadTestEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);

test("the table: what waits is answered yes or no, what is published is corrected, a file goes out and comes back", async () => {
  const tag = randomUUID().slice(0, 8);
  const key = `test-table-${tag}`;
  const name = `Club Tableau ${tag}`;
  const email = `table-${tag}@example.com`;
  const password = `Pw-${randomUUID()}`;
  const before = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = email;
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  const session = await anon.auth.signInWithPassword({ email, password });
  assert.ifError(session.error);
  const headers = { authorization: `Bearer ${session.data.session!.access_token}`, "content-type": "application/json" };
  const get = (query: string, signed = true) => readTable(new Request(`http://x/api/admin/table/?${query}`, { headers: signed ? headers : undefined }));
  const post = (body: unknown) => writeTable(new Request("http://x/api/admin/table/", { method: "POST", headers, body: JSON.stringify(body) }));
  // Numbers no real person holds in the base: random, in a range kept for this test.
  const digits = () => String(Math.floor(Math.random() * 1e6)).padStart(6, "0").replace(/(\d{2})(?=\d)/g, "$1 ");
  const mobile = `07 99 ${digits()}`;
  const other = `07 98 ${digits()}`;
  const fixed = `07 97 ${digits()}`;
  const finding = (id: string, value: string, role: string, extra: Record<string, unknown> = {}) => ({
    id: `${tag}-${id}`, club_key: key, kind: "phone", value, mobile: true, person_name: "Camille Essai", role_raw: role,
    source_url: `https://club-tableau-${tag}.example/staff`, methods: ["tel", "ia"], score: 90, status: "pending", ...extra,
  });
  try {
    assert.ifError((await service.from("scraped_clubs").insert({ club_key: key, name, region: "Bretagne", city: "Rennes", country: "France", site: `https://club-tableau-${tag}.example/`, host: `club-tableau-${tag}.example`, origin: "admin", status: "ok" })).error);
    assert.ifError((await service.from("contact_findings").insert([
      finding("a", mobile, "Entraîneur U17"),
      finding("b", other, "Trésorier"),
      finding("c", "02 99 00 00 00", "Directeur sportif", { mobile: false }),
      finding("d", `contact-${tag}@example.com`, "Responsable seniors", { kind: "email" }),
    ])).error);

    assert.equal((await get(`view=pending&q=${tag}`, false)).status, 401, "the table is closed without a session");

    const pending = await (await get(`view=pending&fresh=1&q=${encodeURIComponent(name)}`)).json();
    assert.equal(pending.total, 4);
    const a = pending.rows.find((r: { id: string }) => r.id === `${tag}-a`);
    assert.deepEqual([a.club, a.country, a.role, a.value, a.sources.length], [name, "France", "Entraîneur U17", mobile, 1]);

    // Yes with a corrected number and a level; no; a landline and an off-topic function are refused.
    const decided = await (await post({ action: "decide", rows: [
      { id: `${tag}-a`, yes: true, value: fixed, role: "Entraîneur U18", level: "Régional 1" },
      { id: `${tag}-b`, yes: true },
      { id: `${tag}-c`, yes: true },
      { id: `${tag}-d`, yes: false },
    ] })).json();
    assert.equal(decided.approved, 1);
    assert.equal(decided.rejected, 1);
    assert.deepEqual(decided.refused.map((r: { id: string }) => r.id).sort(), [`${tag}-b`, `${tag}-c`]);
    assert.match(decided.refused.find((r: { id: string }) => r.id === `${tag}-c`).message, /fixe/);

    const published = await (await get(`view=published&q=${encodeURIComponent(name)}`)).json();
    assert.equal(published.total, 1);
    const line = published.rows[0];
    assert.deepEqual([line.role, line.value, line.level, line.name, line.online], ["Entraîneur U18", fixed, "Régional 1", "Camille Essai", true]);
    const stillWaiting = await (await get(`view=pending&q=${encodeURIComponent(name)}`)).json();
    assert.deepEqual(stillWaiting.rows.map((r: { id: string }) => r.id).sort(), [`${tag}-b`, `${tag}-c`]);

    // A published line is corrected in place; the club's name follows on every line.
    const saved = await (await post({ action: "save", rows: [{ id: line.id, name: "Camille Corrigé", role: "Directeur sportif", club: `${name} FC`, level: "National 3" }] })).json();
    assert.deepEqual([saved.saved, saved.refused.length], [1, 0]);
    const again = (await (await get(`view=published&q=${tag}`)).json()).rows[0];
    assert.deepEqual([again.id, again.club, again.name, again.level], [line.id, `${name} FC`, "Camille Corrigé", "National 3"]);
    assert.match(again.role, /Directeur sportif/);
    const refused = await (await post({ action: "save", rows: [{ id: line.id, role: "Trésorier" }, { id: line.id, value: "01 23" }] })).json();
    assert.equal(refused.refused.length, 2);

    // The file: one line per contact, the phone kept as text; an edited copy says what it changes.
    const file = await (await get(`view=published&q=${tag}&format=csv`)).text();
    const cells = parseCsv(file);
    assert.deepEqual(cells[0], ["Référence", "Club", "Pays", "Fonction", "Nom", "Contact", "Niveau", "Source", "En ligne"]);
    assert.deepEqual([cells.length, cells[1][0], cells[1][5], cells[1][8]], [2, line.id, fixed, "oui"]);
    const same = await (await post({ action: "import", view: "published", csv: file })).json();
    assert.deepEqual([same.changes.length, same.untouched], [0, 1]);
    // Excel drops the leading zero and the spaces of a number, and saves with commas elsewhere.
    const edited = [cells[0], [line.id, `${name} FC`, "France", again.role, "Camille Finale", fixed.replace(/\s/g, "").slice(1), "National 3", cells[1][7], "non"], ["inconnue", "x", "x", "x", "x", "x", "x", "x", "oui"]]
      .map((l) => l.map((v) => `"${v}"`).join(","))
      .join("\n");
    const read = await (await post({ action: "import", view: "published", csv: edited })).json();
    assert.deepEqual([read.changes.length, read.unknown], [1, 1]);
    assert.deepEqual(read.changes[0], { id: line.id, name: "Camille Finale", online: false });
    assert.equal((await (await post({ action: "save", rows: read.changes })).json()).saved, 1);
    const hidden = (await (await get(`view=published&online=no&q=${tag}`)).json()).rows;
    assert.deepEqual([hidden.length, hidden[0]?.name, hidden[0]?.online], [1, "Camille Finale", false]);

    // What waits comes back the same way: an answer per line, nothing for a line left blank.
    const waiting = parseCsv(await (await get(`view=pending&q=${tag}&format=csv`)).text());
    const answers = [waiting[0], ...waiting.slice(1).map((l) => (l[0] === `${tag}-b` ? [...l.slice(0, 9), "non"] : l))].map((l) => l.map((v) => `"${v}"`).join(";")).join("\r\n");
    const readPending = await (await post({ action: "import", view: "pending", csv: answers })).json();
    assert.deepEqual(readPending.changes, [{ id: `${tag}-b`, yes: false }]);
    assert.equal(readPending.untouched, 1);
  } finally {
    process.env.ADMIN_EMAILS = before;
    await service.from("content_items").delete().eq("kind", "contact").eq("data->>clubId", key);
    await service.from("content_items").delete().eq("kind", "club").eq("id", key);
    await service.from("contact_findings").delete().eq("club_key", key);
    await service.from("scraped_clubs").delete().eq("club_key", key);
    if (created.data.user) await service.auth.admin.deleteUser(created.data.user.id);
  }
});
