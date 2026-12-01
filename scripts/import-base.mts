// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/import-base.mts <file.csv> [--apply]
// Import of the associates' database (2026-12-01): contacts already validated by phone, so they go
// online directly. Without --apply nothing is written: the script only counts and lists samples.
//  - a club is recognised by its site, then by its name (same region); otherwise it is created as « listed »;
//  - only mobile phones (06/07) and e-mails are kept; a value already published is never added again;
//  - the role goes through classifyRole, like every other contact (« Éducateur d'équipe U15 » = coach U15).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import type { Club } from "../src/lib/catalogue";
import { builtInCatalogue } from "../src/lib/content";
import { checkContent } from "../src/lib/content-validate";
import { classifyRole, contactOffer, plain, rolePriority, roleCategory, slug } from "../src/lib/contact-rules";
import { everyRow, getAdmin } from "../src/lib/server/admin";
import { cleanValue, forgetPublished, publishedValues } from "../src/lib/server/findings";

const file = process.argv[2];
const apply = process.argv.includes("--apply");
if (!file) throw new Error("Usage: import-base.mts <file.csv> [--apply]");
const SOURCE = "base de données";
const SOURCE_URL = "https://nextmoov.fr/base-de-donnees";

/* ---------- CSV: « ; », BOM, quotes, line breaks inside quotes ---------- */
function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const body = text.replace(/^﻿/, "");
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";") (row.push(cell), (cell = ""));
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim())) out.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell || row.length) (row.push(cell), out.push(row));
  return out;
}
const table = parseCsv(readFileSync(file, "utf8"));
const head = table[0].map((h) => h.trim());
const col = (name: string) => head.findIndex((h) => plain(h) === plain(name));
const C = {
  ligue: col("Ligue"), club: col("Club"), district: col("District"), role: col("Rôle"), name: col("Nom"),
  teams: col("Équipes du club (catégorie + championnat)"), phone: col("Téléphone"), email: col("Email"), official: col("Email officiel club"), site: col("Site club"),
};
if (Object.values(C).some((i) => i < 0)) throw new Error(`Colonnes introuvables : ${JSON.stringify(C)}`);
type Line = { teams: string; ligue: string; club: string; district: string; role: string; name: string; phone: string; email: string; official: string; site: string };
const lines: Line[] = table.slice(1).filter((r) => r.length === head.length).map((r) => ({
  teams: r[C.teams].trim(),
  ligue: r[C.ligue].trim(), club: r[C.club].trim(), district: r[C.district].trim(), role: r[C.role].trim(), name: r[C.name].trim(),
  phone: r[C.phone].trim(), email: r[C.email].trim(), official: r[C.official].trim().toLowerCase(), site: r[C.site].trim(),
}));

/* ---------- Clubs of the file ---------- */
type BaseClub = { categories: Set<string>; key: string; name: string; ligue: string; district: string; site: string; official: string; lines: Line[] };
const bases = new Map<string, BaseClub>();
for (const l of lines) {
  const key = l.official || `${plain(l.club)}|${plain(l.district)}`;
  const b = bases.get(key) ?? { categories: new Set<string>(), key, name: l.club, ligue: l.ligue, district: l.district, site: "", official: l.official, lines: [] };
  if (!b.site && l.site) b.site = l.site;
  for (const t of l.teams.split("|")) {
    const c = /^\s*(U(?:1[4-9]|2[01])|Seniors)\b/.exec(t)?.[1];
    if (c) b.categories.add(c);
  }
  b.lines.push(l);
  bases.set(key, b);
}

/* ---------- Names: the file writes them in capitals, cut at 20 characters ---------- */
const SIGLES = new Set("fc as us es sc cs js rc ca ac af afc os usm asc ss ucs ol om oc ogc aj us sco".split(" "));
const SMALL = new Set("de du des la le les sur en et sous".split(" "));
function displayName(raw: string) {
  const words = raw.replace(/\s+/g, " ").trim().split(" ").map((w, i) => {
    const bare = plain(w).replace(/\./g, "");
    if (bare === "st") return "Saint";
    if (bare === "ste") return "Sainte";
    if (/^([a-z]\.){2,}$/i.test(w) || SIGLES.has(bare)) return bare.toUpperCase();
    if (i > 0 && SMALL.has(bare)) return bare;
    return w.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  });
  return words.join(" ").slice(0, 80);
}

/* ---------- Existing clubs ---------- */
type Scraped = { club_key: string; name: string; region: string; site: string; host: string | null; city: string; country: string };
const admin = getAdmin();
const scraped = (await everyRow<Scraped>((from, to) => admin.from("scraped_clubs").select("club_key,name,region,site,host,city,country").order("club_key").range(from, to))).filter((c) => c.country === "France");
const byHost = new Map<string, Scraped[]>();
for (const c of scraped) if (c.host) byHost.set(c.host, [...(byHost.get(c.host) ?? []), c]);
const hostOf = (raw: string) => {
  try {
    return new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};
const STOP = new Set("o ent ents frat fraternelle olympique olympic gj gr fc as us es ac sc cs os js ss asc usm club football foot de du des la le les d l et en sur sous a section association sportif sportive sports sport union amicale entente jeunesse avenir f c s".split(" "));
const tokens = (name: string) =>
  plain(name)
    .replace(/\b(?:[a-z]\.){2,}/g, (m) => m.replace(/\./g, ""))
    .replace(/[.'’]/g, " ")
    .replace(/\bst\b/g, "saint")
    .replace(/\bste\b/g, "sainte")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t.length > 1 && !STOP.has(t));
const indexed = scraped.map((c) => ({ c, t: tokens(c.name) }));
const sameRegion = (a: string, b: string) => !a || !b || plain(a).replace(/[^a-z]/g, "") === plain(b).replace(/[^a-z]/g, "");
/** CSV names are cut at 20 characters: the last word may be a beginning. */
function covers(csv: string[], known: string[]) {
  return csv.length > 0 && csv.every((t, i) => known.some((k) => k === t || (i === csv.length - 1 && t.length >= 3 && k.startsWith(t))));
}
type Match = { how: "site" | "nom" | "nom-large" | "ambigu" | "nouveau"; club?: Scraped };
function match(b: BaseClub): Match {
  const host = hostOf(b.site);
  if (host && byHost.get(host)?.length === 1) return { how: "site", club: byHost.get(host)![0] };
  const t = tokens(b.name);
  if (!t.length) return { how: "nouveau" };
  const here = indexed.filter((x) => sameRegion(x.c.region, b.ligue));
  const exact = here.filter((x) => covers(t, x.t) && covers(x.t, t));
  if (exact.length === 1) return { how: "nom", club: exact[0].c };
  if (exact.length > 1) return { how: "ambigu" };
  const loose = here.filter((x) => covers(t, x.t));
  if (loose.length === 1 && (t.length >= 2 || t[0].length >= 5)) return { how: "nom-large", club: loose[0].c };
  return { how: loose.length > 1 ? "ambigu" : "nouveau" };
}

/* ---------- Contacts ---------- */
const known = await publishedValues();
const properName = (v: string) => v.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).slice(0, 120);
const mobiles = (raw: string) => raw.split(/[/;,]|\s{2,}/).map((p) => cleanValue("phone", p.trim())).filter((p): p is string => !!p && /^0[67]/.test(p.replace(/\s/g, "")));
const emails = (raw: string) => raw.split(/[\s/;,]+/).map((e) => cleanValue("email", e)).filter((e): e is string => !!e);

type Planned = { clubKey: string; role: string; character: string; tier: string; cost: number; channel: "phone" | "email"; category: string; name: string; phone: string; email: string; findings: { kind: "phone" | "email"; value: string }[] };
const targets: Record<string, { name: string; role: string }[]> = {};
const stats = { lines: lines.length, clubs: bases.size, site: 0, nom: 0, "nom-large": 0, ambigu: 0, nouveau: 0, contacts: 0, officialMails: 0, dupValue: 0, landlineOnly: 0, noValue: 0, offTopic: 0 };
const planned: Planned[] = [];
const newClubs: { key: string; base: BaseClub }[] = [];
const taken = new Set(scraped.map((c) => c.club_key));
const seen = new Set<string>();
const samples: Record<string, string[]> = { "nom-large": [], ambigu: [], nouveau: [] };
const clubOf = new Map<string, string>();
const skipped: string[] = [];

for (const b of bases.values()) {
  const m = match(b);
  stats[m.how === "site" ? "site" : m.how]++;
  if (samples[m.how] && samples[m.how].length < 12) samples[m.how].push(`${b.name} (${b.ligue}/${b.district})${m.club ? ` → ${m.club.name} [${m.club.region}]` : ""}`);
  // Several clubs could be this one: nothing is created or attached, the team decides (listed in the report).
  if (m.how === "ambigu") { skipped.push(`${b.name} (${b.ligue}/${b.district})`); continue; }
  let key = m.club?.club_key;
  if (!key) {
    // Ambiguous or unknown: a club of its own, named after the file. The federal number tells namesakes apart.
    const number = /^(\d{4,})@/.exec(b.official)?.[1] ?? "";
    key = slug(displayName(b.name)).slice(0, 64) || `club-${number}`;
    if (taken.has(key)) key = `${slug(displayName(b.name)).slice(0, 55)}-${number || slug(b.district).slice(0, 8)}`.slice(0, 64);
    if (!key || taken.has(key)) continue;
    taken.add(key);
    newClubs.push({ key, base: b });
  }
  clubOf.set(b.key, key);
  const take = (values: string[]) => values.filter((v) => !known.has(v) && !seen.has(v));
  // The people first, the most useful roles first: a person met twice keeps her best role.
  const rows = [...b.lines].filter((l) => l.name).sort((x, y) => rolePriority(classifyRole(x.role)?.role ?? "") - rolePriority(classifyRole(y.role)?.role ?? ""));
  for (const l of rows) {
    const kind = classifyRole(l.role);
    if (!kind) { stats.offTopic++; continue; }
    const rawPhones = l.phone.split(/[/;,]/).filter((p) => p.trim());
    const ph = mobiles(l.phone);
    const em = emails(l.email);
    if (!ph.length && !em.length) {
      rawPhones.length ? stats.landlineOnly++ : stats.noValue++;
      // A person the federation names for a sporting function, without a way to reach her: the engine looks for it.
      if (!kind.general && l.name) {
        const list = (targets[key] ??= []);
        if (!list.some((t) => t.name === properName(l.name) && t.role === kind.role)) list.push({ name: properName(l.name), role: kind.role });
      }
      continue;
    }
    const phone = take(ph)[0] ?? "";
    const email = take(em)[0] ?? "";
    if (!phone && !email) { stats.dupValue++; continue; }
    const channel = phone ? "phone" : "email";
    const offer = contactOffer(kind, channel, false);
    for (const v of [phone, email]) if (v) seen.add(v);
    planned.push({ clubKey: key, role: kind.role, character: kind.character, tier: offer.tier, cost: offer.cost || 1, channel, category: roleCategory(kind.role), name: properName(l.name), phone, email, findings: [...(phone ? [{ kind: "phone" as const, value: phone }] : []), ...(email ? [{ kind: "email" as const, value: email }] : [])] });
    stats.contacts++;
  }
  // The club's official address, once: a free « contact du club ».
  const official = cleanValue("email", b.official);
  if (official && !known.has(official) && !seen.has(official)) {
    seen.add(official);
    planned.push({ clubKey: key, role: "Contact du club", character: "welcome", tier: "freemium", cost: 0, channel: "email", category: "Toutes catégories", name: "", phone: "", email: official, findings: [{ kind: "email", value: official }] });
    stats.officialMails++;
  }
}

const freq = new Map<string, number>();
for (const x of indexed) for (const t of new Set(x.t)) freq.set(t, (freq.get(t) ?? 0) + 1);
// New clubs that look like a club we already follow: same region, a long word in common.
const doubts = newClubs.flatMap(({ base }) => {
  const mine = tokens(displayName(base.name)).filter((t) => t.length >= 5 && (freq.get(t) ?? 0) <= 4);
  const near = indexed.filter((x) => sameRegion(x.c.region, base.ligue) && x.t.some((t) => mine.some((m) => m === t || (m.length >= 6 && t.startsWith(m)))));
  return near.length ? [{ fichier: `${displayName(base.name)} (${base.district})`, proches: near.slice(0, 3).map((x) => `${x.c.name}${x.c.city ? ` – ${x.c.city}` : ""}`) }] : [];
});
console.log("nouveaux clubs ressemblant à un club déjà suivi :", doubts.length, "sur", newClubs.length);
for (const d of doubts.slice(0, 25)) console.log("  ", d.fichier, "≈", d.proches.join(" | "));
console.log(JSON.stringify(stats, null, 1));
console.log("rapprochés par site / nom exact / nom large :", stats.site, stats.nom, stats["nom-large"], "· ambigus :", stats.ambigu, "· nouveaux clubs :", newClubs.length);
console.log("contacts à publier :", planned.length, `(dont ${planned.filter((p) => p.channel === "phone").length} par téléphone)`);
const byRole: Record<string, number> = {};
for (const p of planned) byRole[p.role] = (byRole[p.role] ?? 0) + 1;
console.log("par fonction :", Object.entries(byRole).sort((a, b) => b[1] - a[1]).slice(0, 14));
for (const [k, v] of Object.entries(samples)) console.log(`\n— exemples « ${k} » :\n  ${v.join("\n  ")}`);
if (process.argv.includes("--targets")) {
  const out = process.argv[process.argv.indexOf("--targets") + 1];
  writeFileSync(out, JSON.stringify(targets));
  console.log(`cibles : ${Object.values(targets).flat().length} personnes sans coordonnées, dans ${Object.keys(targets).length} clubs → ${out}`);
}
const report = file.replace(/\.csv$/, "") + ".rapport.json";
writeFileSync(report, JSON.stringify({ stats, doublons_possibles: doubts, ambigus: skipped, newClubs: newClubs.map((n) => ({ key: n.key, name: n.base.name, ligue: n.base.ligue })), contacts: planned.length }, null, 1));

if (!apply) {
  console.log("\nSimulation : rien n’a été écrit (--apply pour importer).");
  process.exit(0);
}

/* ---------- Writing ---------- */
const now = new Date().toISOString();
const chunk = <T,>(a: T[], n = 400) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const baseByKey = new Map([...bases.values()].map((b) => [clubOf.get(b.key) ?? "", b]));
// 1. New clubs: followed as « listed » (no site to visit), so the engine knows them.
for (const part of chunk(newClubs)) {
  const { error } = await admin.from("scraped_clubs").insert(
    part.map(({ key, base }) => ({ club_key: key, name: displayName(base.name), region: base.ligue, city: "", country: "France", site: base.site ? `https://${base.site.replace(/^https?:\/\//, "")}` : "https://www.fff.fr/", host: base.site ? hostOf(base.site) : null, origin: "liste", status: "listed" })),
  );
  if (error) throw error;
}
// 2. Clubs of the catalogue (created when missing, like the review queue does).
const existing = new Set((await everyRow<{ id: string }>((from, to) => admin.from("content_items").select("id").eq("kind", "club").order("id").range(from, to))).map((r) => r.id));
for (const c of builtInCatalogue().clubs) existing.add(c.id);
const regionOf = new Map(scraped.map((c) => [c.club_key, c.region]));
const clubRows: { kind: string; id: string; data: Club }[] = [];
for (const key of new Set(planned.map((p) => p.clubKey))) {
  if (existing.has(key)) continue;
  const b = baseByKey.get(key);
  const nameOf = (b ? displayName(b.name) : undefined) ?? scraped.find((c) => c.club_key === key)?.name ?? key;
  const checked = checkContent("club", key, { name: nameOf, region: regionOf.get(key) || b?.ligue || "France", city: "", country: "France", categories: b ? [...b.categories] : [], logo: "" }, undefined);
  if (!checked.ok) { console.error(`club ${key} : ${checked.error}`); continue; }
  clubRows.push({ kind: "club", id: key, data: checked.data as unknown as Club });
}
for (const part of chunk(clubRows)) {
  const { error } = await admin.from("content_items").insert(part);
  if (error) throw error;
}
// 3. Contacts and their findings (approved, method « base »).
let published = 0;
const contactRows: Record<string, unknown>[] = [];
const findingRows: Record<string, unknown>[] = [];
for (const p of planned) {
  const contactId = `${p.clubKey}--${createHash("sha256").update(`${p.role}|${p.email}|${p.phone}`).digest("hex").slice(0, 6)}`.slice(0, 64);
  const region = regionOf.get(p.clubKey) || baseByKey.get(p.clubKey)?.ligue || "France";
  const checked = checkContent("contact", contactId, { clubId: p.clubKey, role: p.role, character: p.character, tier: p.tier, cost: p.cost, channel: p.channel, category: p.category, level: "", region }, { name: p.name, email: p.email, phone: p.phone, source: SOURCE });
  if (!checked.ok) { console.error(`${contactId} : ${checked.error}`); continue; }
  contactRows.push({ kind: "contact", id: contactId, data: checked.data, private: checked.private, updated_at: now });
  for (const f of p.findings)
    findingRows.push({ id: createHash("sha256").update(`${p.clubKey}|${f.value}`).digest("hex").slice(0, 20), club_key: p.clubKey, kind: f.kind, value: f.value, mobile: f.kind === "phone", person_name: p.name, role_raw: p.role, source_url: SOURCE_URL, methods: ["base"], score: 1, status: "approved", contact_id: contactId, reviewed_at: now });
  published++;
}
for (const part of chunk(contactRows)) {
  const { error } = await admin.from("content_items").upsert(part);
  if (error) throw error;
}
for (const part of chunk(findingRows)) {
  const { error } = await admin.from("contact_findings").upsert(part, { onConflict: "club_key,value" });
  if (error) throw error;
}
forgetPublished();
console.log(`importé : ${published} contacts, ${newClubs.length} clubs ajoutés au suivi, ${clubRows.length} fiches club créées.`);
