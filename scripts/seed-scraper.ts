// Run: node --import tsx scripts/seed-scraper.ts
// Gives the scraper its first list: every club of the research file whose
// official site is known. Re-runnable: a club already listed is left as it is.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { slug } from "../src/lib/contact-rules";
import { clubName, parseCsv } from "./import-clubs";

process.loadEnvFile(".env.local");
const SOURCE =
  process.env.CLUBS_DIR ?? path.resolve("..", "Base de données", "Enrichissement clubs");
const rows = parseCsv(readFileSync(path.join(SOURCE, "clubs-contacts-fusion.csv"), "utf8"));
const clubs = new Map<string, { club_key: string; name: string; region: string; site: string }>();
for (const row of rows) {
  const key = slug(row.club);
  if (!key || key.length > 64 || clubs.has(key)) continue;
  let site: URL;
  try {
    site = new URL(row.site_officiel);
  } catch {
    continue;
  }
  if (!/^https?:$/.test(site.protocol)) continue;
  // Social pages are not sites to crawl.
  if (/(facebook|instagram|linkedin|twitter|x|youtube)\.com$/.test(site.hostname)) continue;
  clubs.set(key, { club_key: key, name: clubName(row.club), region: row.region, site: site.href });
}
const service = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
service
  .from("scraped_clubs")
  .upsert([...clubs.values()], { onConflict: "club_key", ignoreDuplicates: true, count: "exact" })
  .then(({ error, count }) => {
    if (error) throw error;
    console.log({ sites: clubs.size, added: count });
  });
