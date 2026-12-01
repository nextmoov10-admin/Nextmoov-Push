// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/import-mercato.mts <mercato.json> [--apply]
// Import of a prospecting workbook: one sheet per country, columns Club / Championnat / Contact, the contact being
// free text (« Nom (Fonction) - numéro ou e-mail », one person per line). The sheet is turned into JSON beforehand.
// Without --apply nothing is written. Rules, as for the other imports:
//  - only mobile numbers and e-mails; a value already published is never added again;
//  - a contact without a function is not published: it goes to a file to review (quality before quantity);
//  - a club is recognised by its name in its country, otherwise it is created as « listed ».
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parsePhoneNumberFromString } from "../../scraper/node_modules/libphonenumber-js/max/index.js";
import { builtInCatalogue } from "../src/lib/content";
import { checkContent } from "../src/lib/content-validate";
import { classifyRole, contactOffer, plain, roleCategory, slug } from "../src/lib/contact-rules";
import { everyRow, getAdmin } from "../src/lib/server/admin";
import { cleanValue, forgetPublished, publishedValues } from "../src/lib/server/findings";

const file = process.argv[2];
const apply = process.argv.includes("--apply");
if (!file) throw new Error("Usage: import-mercato.mts <mercato.json> [--apply]");
const SOURCE = "base de données";
const SOURCE_URL = "https://nextmoov.fr/base-de-donnees";

/** Sheet → country as the Réseau writes it, and the region its numbers are dialled from. */
const SHEETS: Record<string, [string, string]> = {
  "Mercato Hiver 2026": ["France", "FR"], "France V2": ["France", "FR"], BELGIQUE: ["Belgique", "BE"], ESPAGNE: ["Espagne", "ES"],
  "Espagne V2": ["Espagne", "ES"], "Luxembourg": ["Luxembourg", "LU"], Hongrie: ["Hongrie", "HU"], Ecosse: ["Royaume-Uni", "GB"],
  Suède: ["Suède", "SE"], Slovénie: ["Slovénie", "SI"], Roumanie: ["Roumanie", "RO"], Tchéquie: ["Tchéquie", "CZ"], Pologne: ["Pologne", "PL"],
  Autriche: ["Autriche", "AT"], Danemark: ["Danemark", "DK"], "Pays-Bas": ["Pays-Bas", "NL"], Portugal: ["Portugal", "PT"], Croatie: ["Croatie", "HR"],
  Norvège: ["Norvège", "NO"], Suisse: ["Suisse", "CH"], Italie: ["Italie", "IT"], Allemagne: ["Allemagne", "DE"],
};
// « FRANCE R1N3N2 » dates from June 2024, says its own header: left out, to be checked first.
const OLD = new Set(["FRANCE R1N3N2"]);

const sheets = JSON.parse(readFileSync(file, "utf8")) as Record<string, string[][]>;

/* ---------- Reading one contact cell ---------- */
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE = /\+?\(?\d[\d ().\-]{6,}\d/g;
const asNumber = (cell: string) => (/^\d(?:\.\d+)?E\d+$/i.test(cell.trim()) ? String(Math.round(Number(cell))) : cell);
/** E.164 for the Réseau when it is a mobile (or may be one); null for a fixed line or garbage. */
function mobileOf(raw: string, region: string): string | null {
  const parsed = parsePhoneNumberFromString(raw.trim(), region as never);
  if (!parsed?.isValid()) return null;
  const type = parsed.getType();
  if (type !== "MOBILE" && type !== "FIXED_LINE_OR_MOBILE") return null;
  if (parsed.countryCallingCode === "33") return cleanValue("phone", `0${parsed.nationalNumber}`);
  return cleanValue("phone", parsed.number);
}
const ABBREVIATIONS: [RegExp, string][] = [
  [/\bd\.?s\.?\b|\bsport ?chef\b|\bsportdirektor\b|\bdirection sportive\b|\bdirecteur sportif\b|sporting director|director deportivo|direttore sportivo/i, "Directeur sportif"],
  [/\bd\.?t\.?\b|director tecnico|directeur technique|technical director/i, "Directeur technique"],
  [/\bd\.?g\.?\b|directeur general|general manager|\bceo\b|executive director|operative director|managing director/i, "Direction du club"],
  [/youth (director|coordinator|manager)|head of youth|academy director|responsable jeunes/i, "Responsable des jeunes"],
  [/technical manager|technical coordinator|head of football/i, "Responsable technique"],
  [/head of talent|talent (manager|scout)/i, "Recrutement"],
  [/head of (recruit\w*|scouting|transfer\w*)|chief scout|resp\w* scouting|recruit\w*|scout\w*/i, "Recrutement"],
];
const ROLE_WORDS = /ceo|youth|talent|academy|coach|adjoint|entraineur|trainer|allenatore|entrenador|treinador|\bds\b|\bdt\b|\bdg\b|scout|recrut|recruit|president|directeur|director|direttore|manager|responsable|\bresp\b|sport ?chef|chef|conseiller|head|\bvice\b|secr|staff|educateur|technique|jeunes/i;
function roleFrom(text: string): string | null {
  const t = plain(text);
  const bits = t.replace(/[()]/g, " ");
  let label = text.trim();
  for (const [re, fr] of ABBREVIATIONS) if (re.test(bits)) {
    // Keep the team when the line names one (« Coach U19 »): the abbreviation only replaces the title.
    label = /coach|entraineur|trainer/.test(bits) && fr !== "Directeur sportif" && fr !== "Recrutement" ? label : fr;
    break;
  }
  if (/\badjoint\b|assistant/.test(bits) && !/recrut|scout/.test(bits)) label = `Coach adjoint ${/u ?(\d{2})/.exec(bits) ? `U${/u ?(\d{2})/.exec(bits)![1]}` : ""}`.trim();
  const kind = classifyRole(label);
  return kind && !kind.general ? kind.role : null;
}
type Person = { name: string; role: string | null; roleRaw: string; phones: string[]; emails: string[] };
function peopleIn(cell: string, region: string): Person[] {
  const out: Person[] = [];
  for (const rawLine of asNumber(cell).split(/\n+/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line || line === "/") continue;
    const emails = [...new Set((line.match(EMAIL) ?? []).map((e) => cleanValue("email", e)).filter((e): e is string => !!e))];
    const rest = line.replace(EMAIL, " ");
    const phones = [...new Set((rest.match(PHONE) ?? []).map((p) => mobileOf(p, region)).filter((p): p is string => !!p))];
    if (!emails.length && !phones.length) continue;
    // What is left once the coordinates are taken out: « Nom (Fonction) », « Fonction - Nom » or « Fonction ».
    const label = rest.replace(PHONE, " ").replace(/\((?:travail|pro|perso|mobile|portable|fixe|work)\)/gi, " ").replace(/\s+/g, " ").replace(/^[\s\-–:/|,;]+|[\s\-–:/|,;]+$/g, "").replace(/\b(?:e-?mail(?: principal)?|mail|tel|tél|gsm|mobile|portable|phone)\b\s*:?/gi, " ").replace(/\s+/g, " ").trim();
    let roleRaw = "";
    let name = "";
    const paren = /\(([^)]+)\)/.exec(label);
    if (paren) {
      roleRaw = paren[1].trim();
      name = label.replace(paren[0], " ").replace(/[-–:/|,;]+/g, " ").replace(/\s+/g, " ").trim();
    } else {
      const parts = label.split(/\s[-–]\s|\s?:\s?/).map((p) => p.trim()).filter(Boolean);
      for (const p of parts) (ROLE_WORDS.test(plain(p)) && !roleRaw ? (roleRaw = p) : (name ||= p));
    }
    out.push({ name: /\d|@/.test(name) || name.split(" ").length > 4 ? "" : name, role: roleRaw ? roleFrom(roleRaw) : null, roleRaw, phones, emails });
  }
  return out;
}

/* ---------- Existing clubs ---------- */
const admin = getAdmin();
type Scraped = { club_key: string; name: string; country: string };
const scraped = await everyRow<Scraped>((f, t) => admin.from("scraped_clubs").select("club_key,name,country").order("club_key").range(f, t));
const STOP = new Set("fc cf cd sc ac as us es ss sd ud rc ca ad ec fk sk nk hnk gnk if ik bk il boldklub football foot futbol club calcio de du des la le les di del el et en sur a the of afc cfc".split(" "));
/** B teams and youth teams are other clubs than the first team: their mark must agree. */
const mark = (n: string) => (/\b(b|ii|2|u ?\d{2}|reserve|reserves|youth|jong|amateure?)\b/.exec(plain(n))?.[1] ?? "").replace(/\s/g, "");
const tokens = (n: string) => plain(n).replace(/\b(?:[a-z]\.){2,}/g, (m) => m.replace(/\./g, "")).replace(/[.'’]/g, " ").replace(/\bst\b/g, "saint").replace(/[^a-z0-9]+/g, " ").split(" ").filter((t) => t.length > 1 && !STOP.has(t) && !/^(ii|u\d{2}|b)$/.test(t));
const covers = (a: string[], b: string[]) => a.length > 0 && a.every((t) => b.includes(t));
const indexed = scraped.map((c) => ({ c, t: tokens(c.name), m: mark(c.name) }));
function find(name: string, country: string): Scraped | "ambigu" | null {
  const t = tokens(name);
  const m = mark(name);
  if (!t.length) return null;
  const here = indexed.filter((x) => x.c.country === country && x.m === m);
  const exact = here.filter((x) => covers(t, x.t) && covers(x.t, t));
  if (exact.length === 1) return exact[0].c;
  if (exact.length > 1) return "ambigu";
  const loose = here.filter((x) => covers(t, x.t));
  return loose.length === 1 && (t.length >= 2 || t[0].length >= 5) ? loose[0].c : loose.length > 1 ? "ambigu" : null;
}

/* ---------- Plan ---------- */
const known = await publishedValues();
const properName = (v: string) => v.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).slice(0, 120);
type Planned = { raw?: string; clubKey: string; role: string; character: string; tier: string; cost: number; channel: "phone" | "email"; category: string; name: string; phone: string; email: string; country: string };
const planned: Planned[] = [];
const review: string[][] = [["Pays", "Club", "Fonction lue", "Nom", "Coordonnée", "Raison"]];
const newClubs = new Map<string, { key: string; name: string; country: string; level: string }>();
const stats = { cells: 0, people: 0, published: 0, noRole: 0, noValue: 0, dup: 0, clubsMatched: 0, clubsNew: 0, clubsAmbiguous: 0, oldSheetSkipped: 0 };
const perCountry: Record<string, { clubs: Set<string>; contacts: number }> = {};
const taken = new Set(scraped.map((c) => c.club_key));
const seen = new Set<string>();
const ambiguous: string[] = [];

for (const [sheet, rows] of Object.entries(sheets)) {
  const key = sheet.trim();
  if (OLD.has(key)) { stats.oldSheetSkipped += rows.length; continue; }
  const [country, region] = SHEETS[key] ?? SHEETS[sheet] ?? [] as unknown as [string, string];
  if (!country) { console.log(`feuille ignorée : ${sheet}`); continue; }
  for (const row of rows.slice(1)) {
    const club = (row[0] ?? "").trim();
    const cell = row[2] ?? "";
    if (!club || !cell.trim() || cell.trim() === "/") continue;
    stats.cells++;
    const people = peopleIn(cell, region);
    if (!people.length) { stats.noValue++; continue; }
    const found = find(club, country);
    if (found === "ambigu") { stats.clubsAmbiguous++; ambiguous.push(`${club} (${country})`); continue; }
    let clubKey = found?.club_key ?? "";
    for (const p of people) {
      stats.people++;
      const values = [...p.phones, ...p.emails];
      const fresh = values.filter((v) => !known.has(v) && !seen.has(v));
      if (!fresh.length) { stats.dup++; continue; }
      if (!p.role) { stats.noRole++; review.push([country, club, p.roleRaw, p.name, fresh.join(" / "), p.roleRaw ? "fonction non reconnue" : "aucune fonction"]); continue; }
      if (!clubKey) {
        clubKey = slug(club).slice(0, 64);
        if (taken.has(clubKey) && !newClubs.has(`${country}|${club}`)) clubKey = `${slug(club).slice(0, 55)}-${slug(country).slice(0, 8)}`.slice(0, 64);
        if (!newClubs.has(`${country}|${club}`)) {
          if (taken.has(clubKey)) continue;
          taken.add(clubKey);
          newClubs.set(`${country}|${club}`, { key: clubKey, name: club.slice(0, 80), country, level: (row[1] ?? "").trim().slice(0, 40) });
          stats.clubsNew++;
        } else clubKey = newClubs.get(`${country}|${club}`)!.key;
      } else if (found) stats.clubsMatched++;
      const phone = p.phones.find((v) => !known.has(v) && !seen.has(v)) ?? "";
      const email = p.emails.find((v) => !known.has(v) && !seen.has(v)) ?? "";
      const kind = classifyRole(p.role)!;
      const channel = phone ? "phone" : "email";
      const offer = contactOffer(kind, channel, false);
      for (const v of [phone, email]) if (v) seen.add(v);
      planned.push({ raw: p.roleRaw, clubKey, role: kind.role, character: kind.character, tier: offer.tier, cost: offer.cost || 1, channel, category: roleCategory(kind.role), name: properName(p.name), phone, email, country });
      const pc = (perCountry[country] ??= { clubs: new Set(), contacts: 0 });
      pc.clubs.add(clubKey);
      pc.contacts++;
      stats.published++;
    }
  }
}
if (process.argv.includes("--sample")) {
  // For checking the reading by eye: function as written, function as filed, name. No coordinate.
  const picks = [...Array(planned.length).keys()].sort(() => Math.random() - 0.5).slice(0, 25);
  console.log(picks.map((i) => `${planned[i].country} | ${planned[i].raw} → ${planned[i].role} | ${planned[i].name || "(sans nom)"}`).join("\n"));
}
console.log(JSON.stringify(stats, null, 1));
console.log("par pays :", Object.fromEntries(Object.entries(perCountry).map(([k, v]) => [k, `${v.contacts} contacts, ${v.clubs.size} clubs`])));
const byRole: Record<string, number> = {};
for (const p of planned) byRole[p.role] = (byRole[p.role] ?? 0) + 1;
console.log("par fonction :", Object.entries(byRole).sort((a, b) => b[1] - a[1]).slice(0, 12));
console.log(`clubs ajoutés : ${newClubs.size} · clubs ambigus mis de côté : ${ambiguous.length}`);
console.log("exemples :", planned.slice(0, 6).map((p) => `${p.country} | ${p.clubKey} | ${p.role} | ${p.name || "(sans nom)"} | ${p.phone ? p.phone.replace(/\d(?=\d{3})/g, "•") : p.email.replace(/^[^@]+/, "•••")}`));
const csv = review.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
const reviewFile = file.replace(/\.json$/, "-a-verifier.csv");
writeFileSync(reviewFile, "﻿" + csv);
console.log(`à vérifier (sans fonction exploitable) : ${review.length - 1} lignes → ${reviewFile}`);
if (!apply) {
  console.log("\nSimulation : rien n’a été écrit (--apply pour importer).");
  process.exit(0);
}

/* ---------- Writing ---------- */
const now = new Date().toISOString();
const chunk = <T,>(a: T[], n = 400) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
for (const part of chunk([...newClubs.values()])) {
  const { error } = await admin.from("scraped_clubs").insert(part.map((c) => ({ club_key: c.key, name: c.name, region: "", city: "", country: c.country, site: SOURCE_URL, host: null, origin: "liste", status: "listed" })));
  if (error) throw error;
}
const existing = new Set((await everyRow<{ id: string }>((f, t) => admin.from("content_items").select("id").eq("kind", "club").order("id").range(f, t))).map((r) => r.id));
for (const c of builtInCatalogue().clubs) existing.add(c.id);
const nameOf = new Map([...scraped.map((c) => [c.club_key, c.name] as const), ...[...newClubs.values()].map((c) => [c.key, c.name] as const)]);
const countryOf = new Map([...scraped.map((c) => [c.club_key, c.country] as const), ...[...newClubs.values()].map((c) => [c.key, c.country] as const)]);
const levelOf = new Map([...newClubs.values()].map((c) => [c.key, c.level]));
const clubRows: Record<string, unknown>[] = [];
for (const key of new Set(planned.map((p) => p.clubKey))) {
  if (existing.has(key)) continue;
  const country = countryOf.get(key) ?? "France";
  const checked = checkContent("club", key, { name: nameOf.get(key) ?? key, region: country, city: "", country, categories: [], logo: "", ...(levelOf.get(key) ? { level: levelOf.get(key) } : {}) }, undefined);
  if (!checked.ok) { console.error(`club ${key} : ${checked.error}`); continue; }
  clubRows.push({ kind: "club", id: key, data: checked.data });
}
for (const part of chunk(clubRows)) {
  const { error } = await admin.from("content_items").insert(part);
  if (error) throw error;
}
const contactRows: Record<string, unknown>[] = [];
const findingRows: Record<string, unknown>[] = [];
for (const p of planned) {
  const contactId = `${p.clubKey}--${createHash("sha256").update(`${p.role}|${p.email}|${p.phone}`).digest("hex").slice(0, 6)}`.slice(0, 64);
  const checked = checkContent("contact", contactId, { clubId: p.clubKey, role: p.role, character: p.character, tier: p.tier, cost: p.cost, channel: p.channel, category: p.category, level: "", region: p.country }, { name: p.name, email: p.email, phone: p.phone, source: SOURCE });
  if (!checked.ok) { console.error(`${contactId} : ${checked.error}`); continue; }
  contactRows.push({ kind: "contact", id: contactId, data: checked.data, private: checked.private, updated_at: now });
  for (const [kind, value] of [["phone", p.phone], ["email", p.email]] as const)
    if (value) findingRows.push({ id: createHash("sha256").update(`${p.clubKey}|${value}`).digest("hex").slice(0, 20), club_key: p.clubKey, kind, value, mobile: kind === "phone", person_name: p.name, role_raw: p.role, source_url: SOURCE_URL, methods: ["base"], score: 1, status: "approved", contact_id: contactId, reviewed_at: now });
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
console.log(`importé : ${contactRows.length} contacts, ${newClubs.size} clubs ajoutés au suivi, ${clubRows.length} fiches club créées.`);
