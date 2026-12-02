// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/tidy-data.mts [--apply]
// Two corrections of the Réseau, both reversible from /admin:
//  - contacts of categories under 14 (U6 to U13) are hidden: the service is for players of 14 and more;
//  - a region written several ways takes the one name the player's profile uses.
// Without --apply it only counts.
import { everyRow, getAdmin } from "../src/lib/server/admin";

const apply = process.argv.includes("--apply");
const admin = getAdmin();
const plainName = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").toLowerCase().trim();
const REGIONS: Record<string, string> = {
  "paris ile-de-france": "Île-de-France",
  mediterranee: "Provence-Alpes-Côte d’Azur",
  "mediterranee (paca)": "Provence-Alpes-Côte d’Azur",
  paca: "Provence-Alpes-Côte d’Azur",
  "provence-alpes-cote d'azur": "Provence-Alpes-Côte d’Azur",
  "rhone-alpes": "Auvergne-Rhône-Alpes",
  aquitaine: "Nouvelle-Aquitaine",
};
const better = (region: unknown) => (typeof region === "string" ? REGIONS[plainName(region)] : undefined);
const YOUNG = /\bU ?(6|7|8|9|10|11|12|13)\b/i;
const OLDER = /\bU ?(14|15|16|17|18|19|20|21)\b|seniors?/i;

type Row = { kind: string; id: string; data: Record<string, unknown>; hidden: boolean };
const rows = await everyRow<Row>((f, t) => admin.from("content_items").select("kind,id,data,hidden").in("kind", ["club", "contact"]).order("kind").order("id").range(f, t));
const now = new Date().toISOString();
const stats = { hidden: 0, clubRegions: 0, contactRegions: 0, engineRegions: 0 };
const changes: Record<string, number> = {};
for (const r of rows) {
  const to = better(r.data.region);
  if (to && to !== r.data.region) {
    r.kind === "club" ? stats.clubRegions++ : stats.contactRegions++;
    if (r.kind === "club") changes[`${r.data.region} → ${to}`] = (changes[`${r.data.region} → ${to}`] ?? 0) + 1;
    if (apply) {
      const { error } = await admin.from("content_items").update({ data: { ...r.data, region: to }, updated_at: now }).eq("kind", r.kind).eq("id", r.id);
      if (error) throw error;
    }
  }
  if (r.kind !== "contact" || r.hidden) continue;
  const text = `${r.data.role ?? ""} ${r.data.category ?? ""}`;
  if (!YOUNG.test(text) || OLDER.test(text)) continue;
  stats.hidden++;
  if (apply) {
    const { error } = await admin.from("content_items").update({ hidden: true, updated_at: now }).eq("kind", "contact").eq("id", r.id);
    if (error) throw error;
  }
}
// The engine's list keeps the same names, so the next validated contact does not bring the old one back.
const engine = await everyRow<{ club_key: string; region: string }>((f, t) => admin.from("scraped_clubs").select("club_key,region").order("club_key").range(f, t));
for (const c of engine) {
  const to = better(c.region);
  if (!to || to === c.region) continue;
  stats.engineRegions++;
  if (apply) {
    const { error } = await admin.from("scraped_clubs").update({ region: to }).eq("club_key", c.club_key);
    if (error) throw error;
  }
}
console.log(JSON.stringify(stats), changes);
console.log(apply ? "Corrections faites." : "Simulation : rien n’a été modifié (--apply pour corriger).");
