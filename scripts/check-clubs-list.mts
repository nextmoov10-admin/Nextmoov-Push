// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/check-clubs-list.mts <clubs.json>
// Compares a list of clubs (Région, Club, Catégories présentes) with the Réseau: nothing is written.
import { readFileSync, writeFileSync } from "node:fs";
import { plain } from "../src/lib/contact-rules";
import { everyRow, getAdmin } from "../src/lib/server/admin";

const list = JSON.parse(readFileSync(process.argv[2], "utf8")) as Record<string, string>[];
const admin = getAdmin();
const STOP = new Set("o ent ents frat fraternelle olympique olympic gj gr fc as us es ac sc cs os js ss asc usm club football foot de du des la le les d l et en sur sous a section association sportif sportive sports sport union amicale entente jeunesse avenir f c s".split(" "));
const tokens = (n: string) => plain(n).replace(/\b(?:[a-z]\.){2,}/g, (m) => m.replace(/\./g, "")).replace(/[.'’]/g, " ").replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte").replace(/[^a-z0-9]+/g, " ").split(" ").filter((t) => t.length > 1 && !STOP.has(t));
const covers = (a: string[], b: string[]) => a.length > 0 && a.every((t, i) => b.some((k) => k === t || (i === a.length - 1 && t.length >= 3 && k.startsWith(t))));
const rg = (v: string) => plain(v).replace(/[^a-z]/g, "");
const canon = (r: string) => (/mediterranee|paca|provence/.test(rg(r)) ? "paca" : /iledefrance/.test(rg(r)) ? "idf" : rg(r));

const clubs = (await everyRow<{ club_key: string; name: string; region: string; country: string }>((f, t) => admin.from("scraped_clubs").select("club_key,name,region,country").eq("country", "France").order("club_key").range(f, t))).map((c) => ({ c, t: tokens(c.name) }));
const contacts = await everyRow<{ data: { clubId: string } }>((f, t) => admin.from("content_items").select("data").eq("kind", "contact").eq("hidden", false).order("id").range(f, t));
const withContact = new Set(contacts.map((r) => r.data.clubId));
const out = { found: 0, foundWithContact: 0, missing: [] as Record<string, string>[], ambiguous: 0 };
for (const x of list) {
  const t = tokens(x["Club"]);
  const here = clubs.filter((k) => canon(k.c.region) === canon(x["Région"]) || !k.c.region);
  const exact = here.filter((k) => covers(t, k.t) && covers(k.t, t));
  const loose = exact.length ? exact : here.filter((k) => covers(t, k.t) && (t.length >= 2 || (t[0]?.length ?? 0) >= 5));
  if (loose.length === 1) {
    out.found++;
    if (withContact.has(loose[0].c.club_key)) out.foundWithContact++;
  } else if (loose.length > 1) out.ambiguous++;
  else out.missing.push({ Région: x["Région"], Club: x["Club"], Catégories: x["Catégories présentes"], Ville: x["Ville"] });
}
console.log(`clubs de la liste : ${list.length}`);
console.log(`déjà dans le Réseau : ${out.found} (dont ${out.foundWithContact} avec au moins un contact publié) · ambigus : ${out.ambiguous} · absents : ${out.missing.length}`);
const csv = ["Région;Club;Catégories;Ville", ...out.missing.map((m) => [m.Région, m.Club, m.Catégories, m.Ville].join(";"))].join("\n");
writeFileSync(process.argv[2].replace(/\.json$/, "-absents.csv"), "﻿" + csv);
console.log(out.missing.slice(0, 15).map((m) => `${m.Club} (${m.Région})`).join("\n"));
