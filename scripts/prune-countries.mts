// Keeps the engine on the countries the founders chose and removes what it holds for the
// others. Clubs that have a published contact are left alone: what players can see is not
// touched here. Everything removed is first written to a file.
// With --published, the clubs of the other countries already shown in the Réseau go as well,
// with their contacts (decision of the founders, 2026-11-30).
// Usage: node --env-file=.env.local --import tsx scripts/prune-countries.mts <backup.json> [--apply] [--published] "France" "Espagne" …
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";

const [backup, ...rest] = process.argv.slice(2);
const apply = rest.includes("--apply");
const alsoPublished = rest.includes("--published");
const keep = rest.filter((a) => !a.startsWith("--"));
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function every<T>(table: string, columns: string, order: string) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).order(order).range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as T[]));
    if (data!.length < 1000) return rows;
  }
}

async function main() {
  if (keep.length < 2) throw new Error("liste de pays manquante");
  const clubs = await every<Record<string, unknown> & { club_key: string; country: string }>("scraped_clubs", "*", "club_key");
  const findings = await every<Record<string, unknown> & { club_key: string; status: string }>("contact_findings", "*", "id");
  const outside = new Set(clubs.filter((c) => !keep.includes(c.country)).map((c) => c.club_key));
  const published = new Set(alsoPublished ? [] : findings.filter((f) => outside.has(f.club_key) && f.status === "approved").map((f) => f.club_key));
  // What the Réseau shows for those countries: the club's card and its contacts.
  const content = alsoPublished ? await every<{ kind: string; id: string; data: Record<string, unknown> } & Record<string, unknown>>("content_items", "*", "id") : [];
  const shownClubs = content.filter((i) => i.kind === "club" && typeof i.data.country === "string" && !keep.includes(i.data.country as string));
  const shownIds = new Set(shownClubs.map((c) => c.id));
  const shownContacts = content.filter((i) => i.kind === "contact" && shownIds.has(String(i.data.clubId ?? "")));
  if (alsoPublished) console.log(`dans le Réseau : ${shownClubs.length} clubs et ${shownContacts.length} contacts publiés à retirer (${shownClubs.map((c) => c.data.name).join(", ")})`);
  const gone = clubs.filter((c) => outside.has(c.club_key) && !published.has(c.club_key));
  const goneKeys = new Set(gone.map((c) => c.club_key));
  const goneFindings = findings.filter((f) => goneKeys.has(f.club_key));
  console.log(`${clubs.length} clubs suivis, ${outside.size} hors des pays gardés`);
  console.log(`à retirer : ${gone.length} clubs et ${goneFindings.length} contacts (${goneFindings.filter((f) => f.status === "pending").length} en attente, ${goneFindings.filter((f) => f.status === "rejected").length} rejetés)`);
  console.log(`laissés en place : ${published.size} clubs hors de ces pays qui ont un contact publié`);
  writeFileSync(backup, JSON.stringify({ at: new Date().toISOString(), keep, clubs: gone, findings: goneFindings, content: [...shownClubs, ...shownContacts] }));
  console.log(`copie écrite : ${backup}`);
  if (!apply) return console.log("essai à blanc : rien n’a été modifié (--apply pour appliquer)");
  for (const [kind, list] of [["contact", shownContacts], ["club", shownClubs]] as const) {
    const ids = list.map((i) => i.id);
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await db.from("content_items").delete().eq("kind", kind).in("id", ids.slice(i, i + 100));
      if (error) throw new Error(`retrait du Réseau : ${error.code} ${error.message}`);
    }
  }
  const keys = [...goneKeys];
  for (let i = 0; i < keys.length; i += 100) {
    const { error } = await db.from("scraped_clubs").delete().in("club_key", keys.slice(i, i + 100));
    if (error) throw new Error(`suppression : ${error.code} ${error.message}`);
  }
  const { error } = await db.from("scraper_settings").upsert({ key: "countries", value: keep, updated_at: new Date().toISOString() });
  if (error) throw new Error(`pays actifs : ${error.code}`);
  console.log("appliqué : clubs retirés, pays actifs du moteur mis à jour");
}
main();
