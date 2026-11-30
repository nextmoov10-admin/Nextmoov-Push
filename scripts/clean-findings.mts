// Applies to the waiting list the rules the engine now follows when it reads a page: abroad, a
// date, a season, a score or a postcode is not a phone number. Only numbers found in plain text
// (never a « tel: » link, a PDF or an open source) and still waiting are judged. Rejected rows
// keep `reviewed_by` empty: that is how an automatic rejection is told from a person's.
// Usage: node --env-file=.env.local --import tsx scripts/clean-findings.mts [--apply]
import { createClient } from "@supabase/supabase-js";
import { createRequire } from "node:module";

const { parsePhoneNumberFromString } = createRequire("/root/NextMove/scraper/package.json")("libphonenumber-js/max");
const apply = process.argv.includes("--apply");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

type Row = { id: string; club_key: string; value: string; methods: string[]; mobile: boolean };

export function noise(value: string): string | null {
  const number = parsePhoneNumberFromString(value);
  if (!number) return "illisible";
  const n: string = number.nationalNumber;
  if (/^(?:19|20)\d{2}(?:19|20)\d{2}/.test(n)) return "saison";
  if (/(?:0[1-9]|[12]\d|3[01])(?:0[1-9]|1[0-2])20(?:1[5-9]|2\d|30)/.test(n)) return "date";
  if (/^20(?:1[5-9]|2\d|30)/.test(n) && n.length <= 7) return "année";
  if (n.length < 6) return "trop court";
  if (!number.isValid()) return "numéro impossible dans ce pays";
  return null;
}

// The pages the engine no longer reads (see NEWS_PATH in scraper/src/extract.mjs), and squad lists.
const NEWS_PATH =
  /(^|\/)(posts?|news|actualites?|actus?|articles?|blog|nieuws|noticias|notizie|aktuelles|berichte?|spielberichte?|galler(?:y|ies)|galeries?|photos?|videos?|tabellen?|classements?|calendar|calendrier|kalender|resultats?|ergebnisse|games?|matchs?|matches|spiele|spielplan|shop|boutique|cart|checkout|login|sponsors?|partenaires|historie|histoire|history|palmares|archiv|archive|chronik)(?=[-/.?]|$)/i;
const SQUAD_PATH = /(^|\/)(kader|spieler|players?|squad|roster|effectif|joueurs|plantilla|jugadores|rosa|selectie|spelers)(?=[-/.?]|$)/i;
const pathOf = (url: string) => {
  try {
    return decodeURIComponent(new URL(url).pathname).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  } catch {
    return "";
  }
};

type Any = { id: string; club_key: string; kind: string; value: string; methods: string[]; source_url: string; role_raw: string };
/** Second pass, on every waiting finding: where it was read, and whether it belongs to one club. */
async function everything() {
  const rows: Any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("contact_findings")
      .select("id, club_key, kind, value, methods, source_url, role_raw")
      .eq("status", "pending").order("id").range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as Any[]));
    if (data!.length < 1000) break;
  }
  const clubsOf = new Map<string, Set<string>>();
  for (const r of rows) clubsOf.set(r.value, (clubsOf.get(r.value) ?? new Set()).add(r.club_key));
  const why = new Map<string, number>();
  const reject: string[] = [];
  for (const r of rows) {
    // A link made to call or to write, a PDF, an open source or a model's reading are kept.
    const textOnly = r.methods.length === 1 && r.methods[0] === "regex";
    const path = pathOf(r.source_url);
    const reason =
      clubsOf.get(r.value)!.size >= 3 ? "même coordonnée chez 3 clubs ou plus"
      : textOnly && r.kind === "phone" && SQUAD_PATH.test(path) ? "numéro lu sur une liste de joueurs"
      : textOnly && r.kind === "phone" && NEWS_PATH.test(path) && !r.role_raw ? "numéro lu dans une actualité, des résultats ou un historique"
      : null;
    if (!reason) continue;
    reject.push(r.id);
    const label = `${reason} (${r.kind === "phone" ? "téléphones" : "e-mails"})`;
    why.set(label, (why.get(label) ?? 0) + 1);
  }
  console.log(`${rows.length} contacts en attente (${rows.filter((r) => r.kind === "phone").length} téléphones, ${rows.filter((r) => r.kind === "email").length} e-mails)`);
  for (const [reason, n] of [...why].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(6)}  ${reason}`);
  console.log(`  ${String(reject.length).padStart(6)}  à rejeter au total`);
  if (!apply) return console.log("essai à blanc : rien n’a été modifié (--apply pour appliquer)");
  const now = new Date().toISOString();
  for (let i = 0; i < reject.length; i += 200) {
    const { error } = await db.from("contact_findings").update({ status: "rejected", reviewed_at: now }).in("id", reject.slice(i, i + 200)).eq("status", "pending");
    if (error) throw error;
  }
  console.log("appliqué");
}

async function main() {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("contact_findings")
      .select("id, club_key, value, methods, mobile")
      .eq("status", "pending").eq("kind", "phone").like("value", "+%")
      .order("id").range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as Row[]));
    if (data!.length < 1000) break;
  }
  const clubsOf = new Map<string, Set<string>>();
  for (const r of rows) clubsOf.set(r.value, (clubsOf.get(r.value) ?? new Set()).add(r.club_key));
  const why = new Map<string, number>();
  const reject: string[] = [];
  const mobiles: string[] = [];
  for (const r of rows) {
    const textOnly = r.methods.length === 1 && r.methods[0] === "regex";
    const reason = textOnly ? (noise(r.value) ?? (clubsOf.get(r.value)!.size >= 3 ? "même numéro chez 3 clubs ou plus" : null)) : null;
    if (reason) {
      reject.push(r.id);
      why.set(reason, (why.get(reason) ?? 0) + 1);
    } else if (!r.mobile && parsePhoneNumberFromString(r.value)?.getType() === "MOBILE") mobiles.push(r.id);
  }
  console.log(`${rows.length} numéros étrangers en attente`);
  for (const [reason, n] of [...why].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(6)}  ${reason}`);
  console.log(`  ${String(reject.length).padStart(6)}  à rejeter au total`);
  console.log(`  ${String(mobiles.length).padStart(6)}  portables à marquer`);
  if (!apply) return console.log("essai à blanc : rien n’a été modifié (--apply pour appliquer)");
  const now = new Date().toISOString();
  for (let i = 0; i < reject.length; i += 200) {
    const { error } = await db.from("contact_findings").update({ status: "rejected", reviewed_at: now }).in("id", reject.slice(i, i + 200)).eq("status", "pending");
    if (error) throw error;
  }
  for (let i = 0; i < mobiles.length; i += 200) {
    const { error } = await db.from("contact_findings").update({ mobile: true }).in("id", mobiles.slice(i, i + 200));
    if (error) throw error;
  }
  console.log("appliqué");
}
(process.argv.includes("--pages") ? everything() : main());
