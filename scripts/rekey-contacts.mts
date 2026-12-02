// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/rekey-contacts.mts [--apply]
// One-off: gives every published contact an id that says nothing about its coordinates (see src/lib/contact-id.ts).
// The old ids were a plain hash of « role|e-mail|phone »: public, so the coordinates could be tested offline.
// Renames the row and everything that points at it: purchases, findings, reports, notices.
// Without --apply it only counts. With --apply it first writes the old → new table beside the engine's data,
// so that the change can be undone. Contacts built into the app (no row with coordinates) are listed, not renamed:
// they change at the next « npm run import:clubs ».
import { writeFileSync } from "node:fs";
import { contactIdFor } from "../src/lib/contact-id";
import { everyRow, getAdmin } from "../src/lib/server/admin";

const apply = process.argv.includes("--apply");
const admin = getAdmin();
type Row = { id: string; data: { clubId: string; role: string }; private: { email?: string; phone?: string } | null };
const rows = await everyRow<Row>((f, t) => admin.from("content_items").select("id,data,private").eq("kind", "contact").order("id").range(f, t));
const taken = new Set(rows.map((r) => r.id));
const map = new Map<string, string>();
let builtIn = 0;
let same = 0;
// The journal of purchases cannot be rewritten (by design, even by the server): a contact a player already
// unlocked keeps its id, so that what was bought stays readable.
const bought = new Set((await everyRow<{ item_id: string }>((f, t) => admin.from("purchases").select("item_id").eq("item_type", "contact").order("item_id").range(f, t))).map((r) => r.item_id));
let kept = 0;
for (const r of rows) {
  if (!r.private || (!r.private.email && !r.private.phone)) { builtIn++; continue; }
  if (bought.has(r.id)) { kept++; continue; }
  let next = contactIdFor(r.data.clubId, r.data.role, r.private.email ?? "", r.private.phone ?? "");
  if (next === r.id) { same++; continue; }
  // Two contacts of one club with the same mark: the second takes one more letter.
  for (let n = 0; taken.has(next) || [...map.values()].includes(next); n++) next = `${next.slice(0, 62)}${n.toString(36)}`;
  map.set(r.id, next);
  taken.add(next);
}
const count = async (table: string, column: string, extra?: [string, string]) => {
  let n = 0;
  const ids = [...map.keys()];
  for (let i = 0; i < ids.length; i += 200) {
    let q = admin.from(table).select("*", { count: "exact", head: true }).in(column, ids.slice(i, i + 200));
    if (extra) q = q.eq(extra[0], extra[1]);
    const { count: c, error } = await q;
    if (error) throw error;
    n += c ?? 0;
  }
  return n;
};
console.log(`contacts en base : ${rows.length} · à renommer : ${map.size} · déjà bons : ${same} · déjà débloqués, laissés : ${kept} · sans coordonnées en base (intégrés à l'app) : ${builtIn}`);
const refs = {
  trouvailles: await count("contact_findings", "contact_id"),
  signalements: await count("contact_reports", "contact_id"),
  avis: await count("contact_notices", "contact_id"),
};
console.log("références à suivre :", refs);
if (!apply) {
  console.log("Simulation : rien n’a été modifié (--apply pour appliquer).");
  process.exit(0);
}
const backup = `../scraper/data/rekey-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
writeFileSync(backup, JSON.stringify(Object.fromEntries(map)));
console.log(`table ancien → nouveau écrite : ${backup}`);
let done = 0;
for (const [old, next] of map) {
  // The row first: a purchase that pointed at the old id is repaired by the next lines of the same pass.
  for (const [table, column, extra] of [
    ["content_items", "id", ["kind", "contact"]],
    ["contact_findings", "contact_id", null],
    // Only when something points there: these tables are rarely filled.
    ...(refs.signalements ? [["contact_reports", "contact_id", null] as const] : []),
    ...(refs.avis ? [["contact_notices", "contact_id", null] as const] : []),
  ] as const) {
    let q = admin.from(table).update({ [column]: next }).eq(column, old);
    if (extra) q = q.eq(extra[0], extra[1]);
    const { error } = await q;
    if (error) throw new Error(`${table} ${old} : ${error.message}`);
  }
  if (++done % 500 === 0) console.log(`${done}/${map.size}`);
}
console.log(`renommés : ${done}. Reconstruire et redémarrer le site, puis vérifier un contact acheté.`);
