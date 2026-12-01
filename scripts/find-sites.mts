// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/find-sites.mts [--apply] [--limit N] [--country Pays]
// Official sites of the clubs that have none, read from Wikidata (open data, no key, no cost).
// A club is accepted only when the Wikidata item is a football club, of the same country, whose name agrees with ours
// and that declares an official website. The site then joins the engine's list (status « queued ») and the logo pass reads it.
// Without --apply nothing is written.
import { everyRow, getAdmin } from "../src/lib/server/admin";
import { plain } from "../src/lib/contact-rules";
import { publicUrl } from "../src/lib/server/findings";

const apply = process.argv.includes("--apply");
const limit = Number(process.argv[process.argv.indexOf("--limit") + 1]) || Infinity;
const only = process.argv.includes("--country") ? process.argv[process.argv.indexOf("--country") + 1] : "";
const UA = "NextMoovBot/1.0 (+https://nextmoov.fr)";
const COUNTRY_IDS: Record<string, string[]> = {
  France: ["Q142"], Espagne: ["Q29"], Italie: ["Q38"], Portugal: ["Q45"], "Pays-Bas": ["Q55"], Allemagne: ["Q183"], Belgique: ["Q31"],
  "Royaume-Uni": ["Q145", "Q21", "Q22", "Q25", "Q26"], Suisse: ["Q39"], Autriche: ["Q40"], Pologne: ["Q36"], Danemark: ["Q35"], Suède: ["Q34"],
  Norvège: ["Q20"], Croatie: ["Q224"], Slovénie: ["Q215"], Roumanie: ["Q218"], Tchéquie: ["Q213"], Hongrie: ["Q28"], Luxembourg: ["Q32"],
};
const STOP = new Set("fc cf cd sc ac as us es ss sd ud rc ca ad ec fk sk nk hnk gnk if ik bk il boldklub football foot futbol club calcio de du des la le les di del el et en sur a the of afc cfc".split(" "));
const tokens = (n: string) => plain(n).replace(/\b(?:[a-z]\.){2,}/g, (m) => m.replace(/\./g, "")).replace(/[.'’]/g, " ").replace(/\bst\b/g, "saint").replace(/[^a-z0-9]+/g, " ").split(" ").filter((t) => t.length > 1 && !STOP.has(t));
const same = (a: string, b: string) => {
  const x = tokens(a);
  const y = tokens(b);
  return x.length > 0 && x.every((t) => y.includes(t)) && y.every((t) => x.includes(t));
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function api(params: Record<string, string>) {
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: "json", origin: "*", ...params })}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (res?.ok) return res.json() as Promise<Record<string, any>>;
    await sleep(2000 * (attempt + 1));
  }
  return null;
}
const claimIds = (item: any, prop: string): string[] => (item?.claims?.[prop] ?? []).map((c: any) => c?.mainsnak?.datavalue?.value?.id).filter(Boolean);

async function siteOf(name: string, country: string): Promise<string | null> {
  const found = await api({ action: "wbsearchentities", search: name, language: "en", uselang: "en", type: "item", limit: "6" });
  const ids: string[] = (found?.search ?? []).filter((s: any) => same(String(s.label ?? ""), name) || (s.aliases ?? []).some?.((a: string) => same(a, name)) || same(String(s.match?.text ?? ""), name)).map((s: any) => s.id);
  if (!ids.length) return null;
  const data = await api({ action: "wbgetentities", ids: ids.join("|"), props: "claims", format: "json" });
  const accepted = (COUNTRY_IDS[country] ?? []);
  const sites: string[] = [];
  for (const id of ids) {
    const item = data?.entities?.[id];
    const football = claimIds(item, "P641").includes("Q2736") || claimIds(item, "P31").some((q) => ["Q476028", "Q15944511", "Q103229495"].includes(q));
    const where = [...claimIds(item, "P17"), ...claimIds(item, "P495")];
    if (!football || !where.some((q) => accepted.includes(q))) continue;
    for (const c of item?.claims?.P856 ?? []) {
      const value = c?.mainsnak?.datavalue?.value;
      if (typeof value === "string" && c.rank !== "deprecated") sites.push(value);
    }
  }
  // One candidate only: two clubs of the same name in one country are not told apart.
  const unique = [...new Set(sites.map((s) => s.replace(/\/+$/, "")))];
  return unique.length === 1 ? unique[0] : null;
}

const admin = getAdmin();
type Row = { club_key: string; name: string; country: string };
let clubs = await everyRow<Row>((f, t) => admin.from("scraped_clubs").select("club_key,name,country").is("host", null).eq("status", "listed").order("club_key").range(f, t));
// In the Réseau only: a club without contact does not need a logo.
const inReseau = new Set((await everyRow<{ id: string }>((f, t) => admin.from("content_items").select("id").eq("kind", "club").order("id").range(f, t))).map((r) => r.id));
clubs = clubs.filter((c) => inReseau.has(c.club_key) && c.country in COUNTRY_IDS && (!only || c.country === only));
// Professional clubs first: Wikidata knows them best.
clubs.sort((a, b) => Number(a.country === "France") - Number(b.country === "France"));
clubs = clubs.slice(0, limit);
console.log(`clubs sans site dans le Réseau à chercher : ${clubs.length}`);

const stats = { found: 0, none: 0, refused: 0 };
const examples: string[] = [];
for (const [i, c] of clubs.entries()) {
  const raw = await siteOf(c.name, c.country).catch(() => null);
  await sleep(350);
  const url = raw ? publicUrl(raw) : null;
  if (!url) { raw ? stats.refused++ : stats.none++; continue; }
  stats.found++;
  if (examples.length < 12) examples.push(`${c.name} (${c.country}) → ${url.hostname}`);
  if (apply) {
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    // A site already followed under another name stays that club's: no second club on the same host.
    const { data: twin } = await admin.from("scraped_clubs").select("club_key").eq("host", host).limit(1);
    if (twin?.length) { stats.found--; stats.refused++; continue; }
    const { error } = await admin.from("scraped_clubs").update({ site: url.href, host, status: "queued", origin: "wikidata" }).eq("club_key", c.club_key);
    if (error) throw error;
  }
  if ((i + 1) % 50 === 0) console.log(`${i + 1}/${clubs.length}`, JSON.stringify(stats));
}
console.log(JSON.stringify(stats));
console.log(examples.join("\n"));
console.log(apply ? "Sites enregistrés (statut « queued »)." : "Simulation : rien n’a été écrit (--apply pour enregistrer).");
