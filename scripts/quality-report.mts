// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/quality-report.mts [fichier.csv]
// Read-only. Lists what a person should look at in the Réseau: clubs present twice, names cut short,
// contacts of categories under 14, regions written several ways, general contacts left in the review queue.
// No phone number or e-mail is written in the file.
import { writeFileSync } from "node:fs";
import { classifyRole, plain } from "../src/lib/contact-rules";
import { duplicatesOf, findingBucket } from "../src/lib/finding-sort";
import { everyRow, getAdmin } from "../src/lib/server/admin";
import { serverCatalogue } from "../src/lib/server/content";
import { publishedValues, type Finding, type ScrapedClub } from "../src/lib/server/findings";

const out = process.argv[2] ?? "qualite.csv";
const admin = getAdmin();
const { clubs, contacts } = await serverCatalogue();
const scraped = await everyRow<ScrapedClub & { note: string }>((f, t) => admin.from("scraped_clubs").select("*").order("club_key").range(f, t));
const byKey = new Map(scraped.map((c) => [c.club_key, c]));
const rows: string[][] = [["Problème", "Club", "Pays", "Région", "Ville", "Détail", "Contacts publiés", "Référence"]];
const count = new Map<string, number>();
for (const c of contacts) count.set(c.clubId, (count.get(c.clubId) ?? 0) + 1);
const country = (c: { country?: string }) => c.country ?? "France";
const line = (problem: string, c: (typeof clubs)[number], detail: string) =>
  rows.push([problem, c.name, country(c), c.region ?? "", c.city ?? "", detail, String(count.get(c.id) ?? 0), c.id]);

// 1. Clubs twice: same words in the name, same country.
const STOP = new Set("fc cf sc ac as us es ss rc ca ad football foot club de du des la le les l d et sur a".split(" "));
const words = (n: string) => plain(n).replace(/\bst\b/g, "saint").replace(/[^a-z0-9]+/g, " ").split(" ").filter((t) => t.length > 1 && !STOP.has(t)).sort().join(" ");
const groups = new Map<string, typeof clubs>();
for (const c of clubs) {
  const key = `${country(c)}|${words(c.name)}`;
  if (!words(c.name)) continue;
  groups.set(key, [...(groups.get(key) ?? []), c]);
}
let twins = 0;
for (const g of groups.values()) {
  if (g.length < 2) continue;
  twins++;
  for (const c of g) line("Club peut-être en double", c, `à comparer avec : ${g.filter((o) => o !== c).map((o) => `${o.name}${o.city ? ` (${o.city})` : ""}`).join(" / ")}`);
}

// 2. Names cut at 20 characters by the source file.
// Only the clubs that came from the imported file: elsewhere a name of 20 characters is a whole name.
const cut = clubs.filter((c) => c.name.length === 20 && byKey.get(c.id)?.origin === "liste");
for (const c of cut) line("Nom peut-être coupé", c, "nom de 20 caractères tout juste : à relire");

// 3. Contacts of categories under 14.
const YOUNG = /\bU ?(6|7|8|9|10|11|12|13)\b/i;
const byId = new Map(clubs.map((c) => [c.id, c]));
let young = 0;
for (const k of contacts) {
  const text = `${k.role} ${k.category}`;
  if (!YOUNG.test(text) || /\bU ?(14|15|16|17|18|19|20|21)\b|seniors?/i.test(text)) continue;
  const c = byId.get(k.clubId);
  if (!c) continue;
  young++;
  rows.push(["Contact moins de 14 ans", c.name, country(c), c.region ?? "", c.city ?? "", `${k.role}${k.category ? ` · ${k.category}` : ""} (${k.channel === "phone" ? "téléphone" : "e-mail"})`, String(count.get(c.id) ?? 0), k.id]);
}

// 4. Regions: how each one is written, with the number of clubs.
const regions = new Map<string, number>();
for (const c of clubs) regions.set(`${country(c)}|${c.region ?? ""}`, (regions.get(`${country(c)}|${c.region ?? ""}`) ?? 0) + 1);
for (const [key, n] of [...regions].sort()) {
  const [where, region] = key.split("|");
  rows.push(["Région (écriture)", "", where, region || "(vide)", "", `${n} clubs`, "", ""]);
}

// 5. General contacts left in the queue because the club already shows two.
const pool = await everyRow<Finding>((f, t) => admin.from("contact_findings").select("*").eq("status", "pending").order("id").range(f, t));
const dup = duplicatesOf(pool, (key) => byKey.get(key)?.name ?? key);
const known = await publishedValues();
let waiting = 0;
for (const f of pool) {
  const club = byKey.get(f.club_key);
  if (!club || !f.methods.includes("ia")) continue;
  if (findingBucket(f, { site: club.site ?? "", agency: club.origin === "agence", note: club.note }, dup.get(f.id)).bucket !== "sure") continue;
  if (f.kind === "phone" && !f.mobile) continue;
  if (known.has(f.value) || known.has(f.value.trim().toLowerCase())) continue;
  const kind = club.origin === "agence" ? { general: false } : classifyRole(f.role_raw || "club");
  if (!kind?.general) continue;
  waiting++;
  rows.push(["Contact général en attente", club.name, club.country, "", "", `${f.role_raw || "contact du club"} (${f.kind === "phone" ? "téléphone" : "e-mail"})`, String(count.get(f.club_key) ?? 0), f.id]);
}

const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
writeFileSync(out, `﻿${csv}\r\n`);
console.log(JSON.stringify({ clubs: clubs.length, contacts: contacts.length, groupesEnDouble: twins, nomsCoupes: cut.length, moinsDe14: young, ecrituresDeRegion: regions.size, generauxEnAttente: waiting }));
console.log(`écrit : ${out}`);
