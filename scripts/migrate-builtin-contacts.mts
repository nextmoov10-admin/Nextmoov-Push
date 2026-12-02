// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/migrate-builtin-contacts.mts [--apply]
// One-off, after rekey-contacts: the contacts built into the app (catalogue.generated.json) still carried the old
// public ids, readable in the browser bundle. Each one moves to the database under a new id, with its coordinates
// (data/contact-secrets.json); the built-in copy is hidden. A contact a player already unlocked keeps its id.
// Once applied, the « contacts » list of catalogue.generated.json can be emptied.
import { readFileSync } from "node:fs";
import { builtInCatalogue } from "../src/lib/content";
import { checkContent } from "../src/lib/content-validate";
import { contactIdFor } from "../src/lib/contact-id";
import { everyRow, getAdmin } from "../src/lib/server/admin";
import { forgetContent } from "../src/lib/server/content";

const apply = process.argv.includes("--apply");
const admin = getAdmin();
const built = builtInCatalogue().contacts;
const secrets = JSON.parse(readFileSync("data/contact-secrets.json", "utf8")) as Record<string, { name?: string; email?: string; phone?: string; source?: string }>;
const rows = new Map((await everyRow<{ id: string; data: Record<string, unknown>; private: Record<string, string> | null; hidden: boolean }>((f, t) => admin.from("content_items").select("id,data,private,hidden").eq("kind", "contact").order("id").range(f, t))).map((r) => [r.id, r]));
const bought = new Set((await everyRow<{ item_id: string }>((f, t) => admin.from("purchases").select("item_id").eq("item_type", "contact").order("item_id").range(f, t))).map((r) => r.item_id));
const stats = { builtIn: built.length, alreadyHidden: 0, moved: 0, keptBought: 0, noCoordinate: 0, invalid: 0 };
const now = new Date().toISOString();
for (const b of built) {
  const row = rows.get(b.id);
  if (row?.hidden) { stats.alreadyHidden++; continue; }
  const secret = row?.private ?? secrets[b.id];
  const data = { ...b, ...(row?.data ?? {}) } as typeof b;
  if (!secret || (!secret.email && !secret.phone)) {
    stats.noCoordinate++;
    if (apply) await admin.from("content_items").upsert({ kind: "contact", id: b.id, data: b, hidden: true, updated_at: now });
    continue;
  }
  const keep = bought.has(b.id);
  const id = keep ? b.id : contactIdFor(b.clubId, data.role, secret.email ?? "", secret.phone ?? "");
  const checked = checkContent("contact", id, { ...data, id }, { name: secret.name ?? "", email: secret.email ?? "", phone: secret.phone ?? "", source: secret.source ?? "" });
  if (!checked.ok) { stats.invalid++; console.error(`${b.id} : ${checked.error}`); continue; }
  keep ? stats.keptBought++ : stats.moved++;
  if (!apply) continue;
  let r = await admin.from("content_items").upsert({ kind: "contact", id, data: checked.data, private: checked.private, hidden: false, updated_at: now });
  if (r.error) throw r.error;
  if (!keep) {
    r = await admin.from("content_items").upsert({ kind: "contact", id: b.id, data: b, hidden: true, updated_at: now });
    if (r.error) throw r.error;
    const f = await admin.from("contact_findings").update({ contact_id: id }).eq("contact_id", b.id);
    if (f.error) throw f.error;
  }
}
if (apply) forgetContent();
console.log(JSON.stringify(stats));
console.log(apply ? "Fait." : "Simulation : rien n’a été modifié (--apply pour appliquer).");
