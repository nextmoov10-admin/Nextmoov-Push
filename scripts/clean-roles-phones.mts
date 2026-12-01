// Run: npx tsx --env-file=.env.local scripts/clean-roles-phones.mts [--apply]
// Decisions of 2026-12-01: no landline or fax anywhere in the queue, and no bracket in a function.
// Dry run by default. Only the pending findings are touched: what was decided stands.
import { getAdmin } from "../src/lib/server/admin";

const apply = process.argv.includes("--apply");
const admin = getAdmin();

async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

const landlines = await all<{ id: string }>((from, to) =>
  admin.from("contact_findings").select("id").eq("status", "pending").eq("kind", "phone").eq("mobile", false).order("id").range(from, to),
);
console.log(`téléphones fixes en attente : ${landlines.length}`);

const withBrackets = await all<{ id: string; role_raw: string }>((from, to) =>
  admin.from("contact_findings").select("id, role_raw").eq("status", "pending").like("role_raw", "%(%").order("id").range(from, to),
);
const strip = (role: string) => {
  let out = role;
  for (let i = 0; i < 3; i++) out = out.replace(/\s*\([^()]*\)/g, "");
  return out.replace(/\s{2,}/g, " ").trim();
};
console.log(`fonctions avec parenthèses : ${withBrackets.length}`);
for (const r of withBrackets.slice(0, 5)) console.log(`  ${r.role_raw}  →  ${strip(r.role_raw)}`);

if (!apply) {
  console.log("Simulation : rien n’a été modifié (--apply pour appliquer).");
  process.exit(0);
}
for (let i = 0; i < landlines.length; i += 200) {
  const { error } = await admin.from("contact_findings").delete().in("id", landlines.slice(i, i + 200).map((r) => r.id));
  if (error) throw error;
}
let renamed = 0;
for (const r of withBrackets) {
  const role = strip(r.role_raw);
  if (role === r.role_raw) continue;
  const { error } = await admin.from("contact_findings").update({ role_raw: role }).eq("id", r.id);
  if (error) throw error;
  renamed++;
}
console.log(`supprimés : ${landlines.length} téléphones fixes ; fonctions nettoyées : ${renamed}`);
