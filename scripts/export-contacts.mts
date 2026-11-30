// One CSV per country of what the search engine found, for an outside check of names and roles.
// Usage: node --env-file=.env.local --import tsx scripts/export-contacts.mts <dir> "France" "Belgique" …
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir, ...countries] = process.argv.slice(2);
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

async function every<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

const cell = (v: unknown) => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const slug = (s: string) => s.normalize("NFD").replace(/[^a-zA-Z]+/g, "-").toLowerCase();
const HEAD = ["pays", "club", "ville", "site", "type", "coordonnee", "portable", "nom_trouve", "fonction_trouvee", "page_source", "methode", "score", "statut"];

type Club = { club_key: string; name: string; city: string; site: string; status: string; origin: string };
type Finding = { club_key: string; kind: string; value: string; mobile: boolean; person_name: string; role_raw: string; source_url: string; methods: string[]; score: number; status: string };

async function main() {
  mkdirSync(dir, { recursive: true });
  const all: string[] = [];
  for (const country of countries) {
    const clubs = await every<Club>((a, b) =>
      db.from("scraped_clubs").select("club_key, name, city, site, status, origin").eq("country", country).order("club_key").range(a, b));
    const byKey = new Map(clubs.map((c) => [c.club_key, c]));
    const lines: string[] = [];
    const keys = [...byKey.keys()];
    const withContact = new Set<string>();
    for (let i = 0; i < keys.length; i += 150) {
      const part = keys.slice(i, i + 150);
      const found = await every<Finding>((a, b) =>
        db.from("contact_findings")
          .select("club_key, kind, value, mobile, person_name, role_raw, source_url, methods, score, status")
          .in("club_key", part).neq("status", "rejected").order("club_key").order("id").range(a, b));
      for (const f of found) {
        const c = byKey.get(f.club_key)!;
        withContact.add(f.club_key);
        lines.push([country, c.name, c.city, c.site, f.kind === "phone" ? "telephone" : "email", f.value, f.kind === "phone" ? (f.mobile ? "oui" : "non") : "",
          f.person_name, f.role_raw, f.source_url, f.methods.join("+"), f.score.toFixed(2), f.status === "approved" ? "valide" : "a verifier"].map(cell).join(";"));
      }
    }
    writeFileSync(join(dir, `${slug(country)}.csv`), "﻿" + [HEAD.join(";"), ...lines].join("\n") + "\n");
    all.push(...lines);
    console.log(`${country}: ${clubs.length} clubs suivis, ${withContact.size} avec contact, ${lines.length} contacts`);
  }
  writeFileSync(join(dir, "tous-les-pays.csv"), "﻿" + [HEAD.join(";"), ...all].join("\n") + "\n");
  console.log(`total: ${all.length} contacts`);
}
main();
