import type { Club } from "@/lib/catalogue";
import { builtInCatalogue } from "@/lib/content";
import { checkContent } from "@/lib/content-validate";
import { classifyRole, contactOffer, roleCategory } from "@/lib/contact-rules";
import { duplicatesOf, findingBucket } from "@/lib/finding-sort";
import { answerOf, readSheet, samePhone, SHEET_COLUMNS, toCsv, type Avis, type SheetView, type TableRow } from "@/lib/sheet-csv";
import { everyRow, getAdmin } from "@/lib/server/admin";
import { approveFinding } from "@/lib/server/approve";
import { contactSecret } from "@/lib/server/contact-secrets";
import { contentRows, forgetContent, requireAdmin } from "@/lib/server/content";
import { cleanValue, forgetPublished, publishedValues, type Finding, type ScrapedClub } from "@/lib/server/findings";

export const dynamic = "force-dynamic";

// The contacts as lines of a table: what waits for a decision, and what players already see.
// One line holds what a person checks by hand: club, country, function, contact, level, source.

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const refuse = (message: string, status = 400) => reply({ error: "invalid", message }, status);
const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : undefined;
const plainText = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const AVIS_LABEL: Record<Avis, string> = { sure: "Sûr", check: "À contrôler", off: "Hors sujet", hold: "En réserve", unread: "Non lu" };

type Scraped = Pick<ScrapedClub, "club_key" | "name" | "country" | "site" | "origin" | "note">;
type Stored = { id: string; data: Record<string, unknown>; private: Record<string, unknown> | null; hidden: boolean };
type Loaded = { at: number; pending: TableRow[]; published: TableRow[] };
const KEEP_MS = 60_000;
// The findings no model read yet number tens of thousands: the table takes the best of them.
const UNREAD = 3000;
let loaded: Loaded | null = null;
let loading: Promise<Loaded> | null = null;
const forget = () => {
  loaded = null;
  forgetContent();
  forgetPublished();
};

const sourcesOf = (raw: unknown) =>
  String(raw ?? "")
    .split(/\s*[|\n]\s*|\s+(?=https?:\/\/)/)
    .map((s) => s.trim())
    .filter(Boolean);
const realSite = (site: string | undefined) => (site && !/fff\.fr\/?$|nextmoov\.fr/.test(site) ? site : "");

async function load(): Promise<Loaded> {
  if (loaded && Date.now() - loaded.at < KEEP_MS) return loaded;
  loading ??= (async () => {
    const admin = getAdmin();
    const [scraped, read, best, contacts, rows] = await Promise.all([
      everyRow<Scraped>((f, t) => admin.from("scraped_clubs").select("club_key,name,country,site,origin,note").order("club_key").range(f, t)),
      everyRow<Finding>((f, t) => admin.from("contact_findings").select("*").eq("status", "pending").contains("methods", ["ia"]).order("id").range(f, t)),
      everyRow<Finding>((f, t) => admin.from("contact_findings").select("*").eq("status", "pending").order("score", { ascending: false }).order("id").range(f, t), UNREAD),
      everyRow<Stored>((f, t) => admin.from("content_items").select("id,data,private,hidden").eq("kind", "contact").order("id").range(f, t)),
      contentRows(true),
    ]);
    const byKey = new Map(scraped.map((c) => [c.club_key, c]));
    const clubs = new Map<string, Club & { hidden?: boolean }>();
    for (const c of builtInCatalogue().clubs) clubs.set(c.id, c);
    for (const r of rows) if (r.kind === "club") clubs.set(r.id, { ...(r.data as unknown as Club), id: r.id, hidden: r.hidden });

    const have = new Set(read.map((f) => f.id));
    const pool = [...read, ...best.filter((f) => !have.has(f.id))];
    const twins = duplicatesOf(pool, (key) => byKey.get(key)?.name ?? key);
    const pending = pool.map((f): TableRow => {
      const club = byKey.get(f.club_key);
      const sorted = findingBucket(f, { site: club?.site ?? "", agency: club?.origin === "agence", note: club?.note }, twins.get(f.id));
      return {
        id: f.id,
        clubId: f.club_key,
        club: clubs.get(f.club_key)?.name ?? club?.name ?? f.club_key,
        country: club?.country ?? "France",
        role: f.role_raw ?? "",
        name: f.person_name ?? "",
        kind: f.kind,
        value: f.value,
        level: clubs.get(f.club_key)?.level ?? "",
        category: String((f as unknown as Record<string, string>).category ?? ""),
        sources: sourcesOf(f.source_url),
        site: realSite(club?.site),
        avis: f.methods.includes("ia") ? sorted.bucket : "unread",
        why: sorted.why,
        online: false,
      };
    });
    const published = contacts.flatMap((c): TableRow[] => {
      const club = clubs.get(String(c.data.clubId ?? ""));
      if (!club) return [];
      const secret = (c.private ?? contactSecret(c.id) ?? {}) as Record<string, unknown>;
      const kind = c.data.channel === "email" ? "email" : "phone";
      return [{
        id: c.id,
        clubId: club.id,
        club: club.name,
        country: club.country ?? "France",
        role: String(c.data.role ?? ""),
        name: String(secret.name ?? ""),
        kind,
        value: String(secret[kind] ?? ""),
        level: club.level ?? "",
        category: String(secret.category ?? ""),
        sources: sourcesOf(secret.source),
        site: realSite(byKey.get(club.id)?.site),
        avis: "",
        why: "",
        online: !c.hidden && !club.hidden,
      }];
    });
    const order = (a: TableRow, b: TableRow) => a.club.localeCompare(b.club, "fr") || a.clubId.localeCompare(b.clubId) || a.role.localeCompare(b.role, "fr") || a.id.localeCompare(b.id);
    const fresh = { at: Date.now(), pending: pending.sort(order), published: published.sort(order) };
    loaded = fresh;
    return fresh;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

type Filter = { view: SheetView; q: string; avis: string; country: string; online: string };
function filtered(all: Loaded, f: Filter) {
  const words = plainText(f.q).split(/\s+/).filter(Boolean);
  return all[f.view].filter((r) => {
    if (f.country && r.country !== f.country) return false;
    if (f.view === "pending") {
      // « all » is the queue to check: what a model read. What it did not read is asked for by name.
      if (f.avis === "all" ? r.avis === "unread" : f.avis && r.avis !== f.avis) return false;
    } else if (f.online === "yes" ? !r.online : f.online === "no" ? r.online : false) return false;
    if (!words.length) return true;
    const hay = plainText(`${r.club} ${r.country} ${r.role} ${r.name} ${r.value} ${r.level}`);
    return words.every((w) => hay.includes(w));
  });
}
const filterOf = (p: URLSearchParams): Filter => ({
  view: p.get("view") === "published" ? "published" : "pending",
  q: (p.get("q") ?? "").slice(0, 80),
  avis: ["sure", "check", "off", "hold", "unread"].includes(p.get("avis") ?? "") ? (p.get("avis") as string) : "all",
  country: (p.get("country") ?? "").slice(0, 40),
  online: p.get("online") ?? "",
});
const yesNo = (v: boolean) => (v ? "oui" : "non");
const cells = (r: TableRow, view: SheetView) => [
  r.id, r.club, r.country, r.role, r.name, r.value, r.level, r.sources.join(" | "),
  ...(view === "pending" ? [r.avis ? AVIS_LABEL[r.avis as Avis] : "", ""] : [yesNo(r.online)]),
];

/** The lines of the table, a page at a time, or the whole selection as a file. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    const p = new URL(request.url).searchParams;
    if (p.get("fresh") === "1") loaded = null;
    const all = await load();
    const f = filterOf(p);
    const rows = filtered(all, f);
    if (p.get("format") === "csv") {
      return new Response(toCsv(SHEET_COLUMNS[f.view], rows.map((r) => cells(r, f.view)), 5), {
        headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store" },
      });
    }
    const offset = Math.max(0, Number(p.get("offset")) || 0);
    const limit = Math.min(200, Math.max(1, Number(p.get("limit")) || 100));
    const count = (list: TableRow[], test: (r: TableRow) => boolean) => list.filter(test).length;
    return reply({
      rows: rows.slice(offset, offset + limit),
      total: rows.length,
      counts: {
        pending: count(all.pending, (r) => r.avis !== "unread"),
        sure: count(all.pending, (r) => r.avis === "sure"),
        check: count(all.pending, (r) => r.avis === "check"),
        off: count(all.pending, (r) => r.avis === "off"),
        hold: count(all.pending, (r) => r.avis === "hold"),
        unread: count(all.pending, (r) => r.avis === "unread"),
        published: all.published.length,
        online: count(all.published, (r) => r.online),
      },
      countries: [...new Set(all[f.view].map((r) => r.country))].sort((a, b) => a.localeCompare(b, "fr")),
    });
  } catch (e) {
    console.error(`table: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

type Decision = { id: string; yes: boolean; role?: string; name?: string; value?: string; level?: string };
type Change = { id: string; club?: string; country?: string; role?: string; name?: string; value?: string; level?: string; source?: string; online?: boolean };
type Refused = { id: string; message: string };

/** A phone or an e-mail as the catalogue writes it, or why it cannot be published. */
function checkedValue(raw: string, current: string): { kind: "phone" | "email"; value: string } | string {
  const kind = raw.includes("@") ? "email" : "phone";
  if (kind === "phone" && current && samePhone(raw, current)) return { kind, value: current };
  const value = cleanValue(kind, raw);
  if (!value) return kind === "email" ? "Contact : cette adresse e-mail est illisible." : "Contact : ce numéro est illisible (écris-le comme 06 12 34 56 78, ou +32… à l’étranger).";
  if (kind === "phone" && /^0[1-589]/.test(value)) return "Contact : c’est un numéro fixe. Seuls les mobiles sont publiés.";
  return { kind, value };
}

/** Name, country or level of a club: the change shows on every line of the club. */
async function saveClub(clubId: string, patch: { name?: string; country?: string; level?: string }, userId: string): Promise<string | null> {
  const admin = getAdmin();
  const { data: row, error } = await admin.from("content_items").select("data").eq("kind", "club").eq("id", clubId).maybeSingle();
  if (error) throw error;
  const base = (row?.data as Record<string, unknown> | undefined) ?? (builtInCatalogue().clubs.find((c) => c.id === clubId) as Record<string, unknown> | undefined);
  if (!base) return "Ce club n’existe plus.";
  const before = String(base.country ?? "France");
  const next: Record<string, unknown> = { ...base };
  if (patch.name !== undefined) next.name = patch.name;
  if (patch.level !== undefined) next.level = patch.level;
  if (patch.country !== undefined && patch.country !== before) {
    next.country = patch.country;
    // Abroad the country stands in for the region.
    if (patch.country !== "France" && (!base.region || base.region === before || base.region === "France")) next.region = patch.country;
  }
  const checked = checkContent("club", clubId, next, undefined);
  if (!checked.ok) return checked.error;
  const saved = await admin.from("content_items").upsert({ kind: "club", id: clubId, data: checked.data, updated_at: new Date().toISOString(), updated_by: userId });
  if (saved.error) throw saved.error;
  // The engine's list reads the same name and country.
  const engine: Record<string, string> = {};
  if (patch.name !== undefined) engine.name = String(checked.data.name);
  if (patch.country !== undefined) engine.country = patch.country;
  if (Object.keys(engine).length) {
    const r = await admin.from("scraped_clubs").update(engine).eq("club_key", clubId);
    if (r.error) throw r.error;
  }
  return null;
}

async function decide(decisions: Decision[], userId: string) {
  const admin = getAdmin();
  const stamp = { reviewed_at: new Date().toISOString(), reviewed_by: userId };
  const { data, error } = await admin.from("contact_findings").select("*, scraped_clubs(*)").in("id", decisions.map((d) => d.id));
  if (error) throw error;
  const found = new Map(((data ?? []) as (Finding & { scraped_clubs: ScrapedClub })[]).map((f) => [f.id, f]));
  // The clubs of the batch are looked up once, not once per line.
  const clubsSeen = new Map<string, Club | string>();
  const stored = await contentRows(true);
  for (const f of found.values()) {
    const row = stored.find((r) => r.kind === "club" && r.id === f.club_key);
    if (row) clubsSeen.set(f.club_key, { ...(row.data as unknown as Club), id: f.club_key });
  }
  const known = await publishedValues();
  const refused: Refused[] = [];
  const levels = new Map<string, string>();
  let approved = 0;
  let rejected = 0;
  for (const d of decisions) {
    const f = found.get(d.id);
    if (!f || f.status !== "pending") {
      refused.push({ id: d.id, message: "Cette ligne n’attend plus de décision." });
      continue;
    }
    if (!d.yes) {
      const r = await admin.from("contact_findings").update({ status: "rejected", ...stamp }).eq("id", f.id).eq("status", "pending");
      if (r.error) throw r.error;
      rejected++;
      continue;
    }
    const checked = checkedValue(d.value ?? f.value, f.value);
    if (typeof checked === "string") {
      refused.push({ id: d.id, message: checked });
      continue;
    }
    if (checked.kind === "phone" && checked.value === f.value && !f.mobile) {
      refused.push({ id: d.id, message: "Contact : c’est un numéro fixe. Seuls les mobiles sont publiés." });
      continue;
    }
    if (known.has(checked.value)) {
      refused.push({ id: d.id, message: "Contact : ce numéro ou cet e-mail est déjà publié sur une autre ligne." });
      continue;
    }
    const refusal = await approveFinding({ ...f, kind: checked.kind, value: checked.value }, d.role ?? f.role_raw ?? "", d.name ?? f.person_name ?? "", userId, stamp, clubsSeen);
    if (refusal) {
      refused.push({ id: d.id, message: refusal });
      continue;
    }
    known.add(checked.value);
    approved++;
    if (d.level !== undefined && d.level !== "") levels.set(f.club_key, d.level);
  }
  for (const [clubId, level] of levels) {
    const club = clubsSeen.get(clubId);
    if (typeof club === "object" && (club.level ?? "") === level) continue;
    await saveClub(clubId, { level }, userId);
  }
  return { approved, rejected, refused };
}

async function save(changes: Change[], userId: string) {
  const admin = getAdmin();
  const { data, error } = await admin.from("content_items").select("id,data,private,hidden").eq("kind", "contact").in("id", changes.map((c) => c.id));
  if (error) throw error;
  const rows = new Map(((data ?? []) as Stored[]).map((r) => [r.id, r]));
  const { data: clubRows, error: clubError } = await admin
    .from("content_items")
    .select("id,data")
    .eq("kind", "club")
    .in("id", [...new Set([...rows.values()].map((r) => String(r.data.clubId ?? "")))]);
  if (clubError) throw clubError;
  const agencies = new Set((clubRows ?? []).filter((c) => (c.data as { kind?: string }).kind === "agency").map((c) => c.id as string));
  const known = await publishedValues();
  const refused: Refused[] = [];
  const clubPatches = new Map<string, { name?: string; country?: string; level?: string }>();
  let saved = 0;
  for (const c of changes) {
    const row = rows.get(c.id);
    if (!row) {
      refused.push({ id: c.id, message: "Cette ligne n’existe plus." });
      continue;
    }
    const item = { ...row.data };
    const secret = { ...((row.private ?? contactSecret(row.id) ?? {}) as Record<string, unknown>) };
    const clubId = String(item.clubId ?? "");
    let channel: "phone" | "email" = item.channel === "email" ? "email" : "phone";
    if (c.value !== undefined) {
      const current = String(secret[channel] ?? "");
      const checked = checkedValue(c.value, current);
      if (typeof checked === "string") {
        refused.push({ id: c.id, message: checked });
        continue;
      }
      if (checked.value !== current) {
        if (known.has(checked.value)) {
          refused.push({ id: c.id, message: "Contact : ce numéro ou cet e-mail est déjà publié sur une autre ligne." });
          continue;
        }
        if (checked.kind !== channel) secret[channel] = "";
        channel = checked.kind;
        secret[channel] = checked.value;
        item.channel = channel;
        known.add(checked.value);
      }
    }
    if (c.role !== undefined && c.role !== item.role) {
      if (agencies.has(clubId)) item.role = c.role.slice(0, 80);
      else {
        const kind = classifyRole(c.role);
        if (!kind) {
          refused.push({ id: c.id, message: "Fonction : elle ne concerne pas le recrutement d’un joueur (trésorier, presse, partenariats…)." });
          continue;
        }
        const offer = contactOffer(kind, channel, false);
        Object.assign(item, { role: kind.role, character: kind.character, tier: offer.tier, cost: offer.cost || 1, category: roleCategory(kind.role) });
      }
    }
    if (c.name !== undefined) secret.name = c.name;
    if (c.source !== undefined) secret.source = c.source;
    const checked = checkContent("contact", row.id, item, secret);
    if (!checked.ok) {
      refused.push({ id: c.id, message: checked.error });
      continue;
    }
    const r = await admin.from("content_items").upsert({
      kind: "contact",
      id: row.id,
      data: checked.data,
      private: checked.private,
      ...(c.online !== undefined ? { hidden: !c.online } : {}),
      updated_at: new Date().toISOString(),
      updated_by: userId,
    });
    if (r.error) throw r.error;
    saved++;
    const patch = { ...clubPatches.get(clubId) };
    if (c.club !== undefined) patch.name = c.club;
    if (c.country !== undefined) patch.country = c.country;
    if (c.level !== undefined) patch.level = c.level;
    if (Object.keys(patch).length) clubPatches.set(clubId, patch);
  }
  for (const [clubId, patch] of clubPatches) {
    const refusal = await saveClub(clubId, patch, userId);
    if (refusal) refused.push({ id: changes.find((c) => String(rows.get(c.id)?.data.clubId) === clubId)?.id ?? clubId, message: refusal });
  }
  return { saved, refused };
}

/** What an edited file changes, line by line, without writing anything. */
async function readImport(view: SheetView, csv: string) {
  const sheet = readSheet(csv);
  if (sheet.error) return { error: sheet.error };
  const all = await load();
  const current = new Map(all[view].map((r) => [r.id, r]));
  const changes: (Decision | Change)[] = [];
  const preview: { line: number; club: string; what: string[] }[] = [];
  let unknown = 0;
  let untouched = 0;
  const seen = new Set<string>();
  for (const l of sheet.lines) {
    const row = current.get(l.id);
    if (!row || seen.has(l.id)) {
      unknown++;
      continue;
    }
    seen.add(l.id);
    const what: string[] = [];
    const edit: Record<string, string> = {};
    const differs = (field: "club" | "country" | "role" | "name" | "level", label: string) => {
      const next = l[field];
      if (next === undefined || next === row[field]) return;
      edit[field] = next;
      what.push(`${label} : ${row[field] || "(vide)"} → ${next || "(vide)"}`);
    };
    if (view === "published") differs("club", "Club"), differs("country", "Pays");
    differs("role", "Fonction");
    differs("name", "Nom");
    differs("level", "Niveau");
    if (l.value !== undefined && l.value !== "" && l.value.toLowerCase() !== row.value.toLowerCase() && !(row.kind === "phone" && samePhone(l.value, row.value))) {
      edit.value = l.value;
      what.push(`Contact : ${row.value} → ${l.value}`);
    }
    const answer = answerOf(l.answer);
    if (view === "pending") {
      // A line with no answer waits: its other cells are not read.
      if (answer === null) {
        untouched++;
        continue;
      }
      changes.push({ id: row.id, yes: answer, ...(answer ? edit : {}) });
      preview.push({ line: l.line, club: row.club, what: answer ? ["Validé", ...what] : ["Refusé"] });
      continue;
    }
    if (l.source !== undefined && l.source !== row.sources.join(" | ")) {
      edit.source = l.source;
      what.push("Source modifiée");
    }
    const online = answer !== null && answer !== row.online ? answer : undefined;
    if (online !== undefined) what.push(online ? "Remis en ligne" : "Masqué");
    if (!what.length) {
      untouched++;
      continue;
    }
    changes.push({ id: row.id, ...edit, ...(online !== undefined ? { online } : {}) });
    preview.push({ line: l.line, club: row.club, what });
  }
  return { changes, preview: preview.slice(0, 300), unknown, untouched, lines: sheet.lines.length };
}

const MAX = 50;
const idOk = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,80}$/.test(v);

/** Decisions on what waits, changes to what is published, or the reading of an edited file. */
export async function POST(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return refuse("Demande illisible.");
  }
  try {
    if (body.action === "import") {
      const csv = typeof body.csv === "string" ? body.csv : "";
      if (!csv || csv.length > 3_500_000) return refuse("Ce fichier est vide ou trop lourd (3 Mo au plus).");
      const read = await readImport(body.view === "published" ? "published" : "pending", csv);
      return "error" in read && read.error ? refuse(read.error) : reply(read);
    }
    const list = (Array.isArray(body.rows) ? body.rows : []).filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && idOk((r as { id?: unknown }).id));
    if (!list.length) return refuse("Aucune ligne à enregistrer.");
    if (list.length > MAX) return refuse(`${MAX} lignes au plus par envoi.`);
    if (body.action === "decide") {
      const out = await decide(
        list.map((r) => ({ id: r.id as string, yes: r.yes === true, role: text(r.role, 120), name: text(r.name, 120), value: text(r.value, 200), level: text(r.level, 40) })),
        user.id,
      );
      forget();
      return reply(out);
    }
    if (body.action === "save") {
      const out = await save(
        list.map((r) => ({
          id: r.id as string,
          club: text(r.club, 80),
          country: text(r.country, 40),
          role: text(r.role, 120),
          name: text(r.name, 120),
          value: text(r.value, 200),
          level: text(r.level, 40),
          source: text(r.source, 300),
          ...(typeof r.online === "boolean" ? { online: r.online } : {}),
        })),
        user.id,
      );
      forget();
      return reply(out);
    }
    return refuse("Action inconnue.");
  } catch (e) {
    console.error(`table: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
