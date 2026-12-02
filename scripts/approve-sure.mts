// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/approve-sure.mts [--apply]
// Validates in one go what the review queue of /admin calls « sure »: a function two readings of the page agree on.
// Each finding goes through the same checks as the button of the admin (approveFinding). On top of them:
//  - a phone must be a mobile; a value already published is set aside instead of published twice;
//  - a club never gets more than two general contacts (« Contact du club », secretariat): the others stay in the queue.
// Without --apply it only counts.
import { classifyRole } from "../src/lib/contact-rules";
import { duplicatesOf, findingBucket } from "../src/lib/finding-sort";
import { everyRow, getAdmin } from "../src/lib/server/admin";
import { approveFinding } from "../src/lib/server/approve";
import { forgetContent, serverCatalogue } from "../src/lib/server/content";
import { forgetPublished, publishedValues, type Finding, type ScrapedClub } from "../src/lib/server/findings";
import type { Club } from "../src/lib/catalogue";

const apply = process.argv.includes("--apply");
const admin = getAdmin();
const clubs = await everyRow<ScrapedClub & { note: string }>((f, t) => admin.from("scraped_clubs").select("*").order("club_key").range(f, t));
const byKey = new Map(clubs.map((c) => [c.club_key, c]));
const pool = await everyRow<Finding>((f, t) => admin.from("contact_findings").select("*").eq("status", "pending").order("id").range(f, t));
const twins = duplicatesOf(pool, (key) => byKey.get(key)?.name ?? key);
const known = await publishedValues();
const catalogue = await serverCatalogue();
const GENERAL = /^(Contact|Secrétariat) du club$/;
const generals = new Map<string, number>();
for (const c of catalogue.contacts) if (GENERAL.test(c.role)) generals.set(c.clubId, (generals.get(c.clubId) ?? 0) + 1);

const stats = { pending: pool.length, sure: 0, published: 0, precise: 0, general: 0, alreadyPublished: 0, landline: 0, generalCap: 0, refused: 0 };
const perCountry: Record<string, number> = {};
const why: Record<string, number> = {};
const stamp = { reviewed_at: new Date().toISOString(), reviewed_by: null };
const clubsSeen = new Map<string, Club | string>();
const taken = new Set<string>();
for (const f of pool) {
  const club = byKey.get(f.club_key);
  if (!club || !f.methods.includes("ia")) continue;
  if (findingBucket(f, { site: club.site ?? "", agency: club.origin === "agence", note: club.note }, twins.get(f.id)).bucket !== "sure") continue;
  stats.sure++;
  if (f.kind === "phone" && !f.mobile) { stats.landline++; continue; }
  const value = f.value.trim().toLowerCase();
  if (known.has(f.value) || known.has(value) || taken.has(value)) {
    stats.alreadyPublished++;
    if (apply) await admin.from("contact_findings").update({ status: "rejected", reviewed_at: stamp.reviewed_at }).eq("id", f.id);
    continue;
  }
  const kind = club.origin === "agence" ? { general: false } : classifyRole(f.role_raw || "club");
  if (!kind) { stats.refused++; continue; }
  if (kind.general) {
    if ((generals.get(f.club_key) ?? 0) >= 2) { stats.generalCap++; continue; }
    generals.set(f.club_key, (generals.get(f.club_key) ?? 0) + 1);
  }
  if (apply) {
    const refusal = await approveFinding({ ...f, scraped_clubs: club }, f.role_raw ?? "", f.person_name ?? "", null, stamp, clubsSeen);
    if (refusal) { stats.refused++; why[refusal.slice(0, 60)] = (why[refusal.slice(0, 60)] ?? 0) + 1; continue; }
  }
  taken.add(value);
  stats.published++;
  kind.general ? stats.general++ : stats.precise++;
  perCountry[club.country] = (perCountry[club.country] ?? 0) + 1;
  if (apply && stats.published % 200 === 0) console.log(`${stats.published} publiés`);
}
if (apply) { forgetContent(); forgetPublished(); }
console.log(JSON.stringify(stats, null, 1));
console.log("par pays :", perCountry);
if (Object.keys(why).length) console.log("refus :", why);
console.log(apply ? "Validation faite." : "Simulation : rien n’a été modifié (--apply pour valider).");
