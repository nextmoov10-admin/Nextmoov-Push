import { createHash, randomUUID } from "node:crypto";
import type { Club } from "@/lib/catalogue";
import { builtInCatalogue } from "@/lib/content";
import { checkContent } from "@/lib/content-validate";
import { classifyRole, contactOffer, roleCategory, slug } from "@/lib/contact-rules";
import { scraperCountries } from "@/lib/scraper-countries";
import { everyRow, getAdmin } from "@/lib/server/admin";
import { duplicatesOf, findingBucket, type FindingBucket } from "@/lib/finding-sort";
import { CONTACT_MOVES } from "@/lib/plans";
import { contactSecret } from "@/lib/server/contact-secrets";
import {
  contentPrivate,
  contentRows,
  forgetContent,
  requireAdmin,
  serverCatalogue,
} from "@/lib/server/content";
import { noticeBoard, sendNotice } from "@/lib/server/notices";
import { readCoordinate, removeCoordinate } from "@/lib/server/removals";
import {
  forgetPublished,
  publicUrl,
  type Finding,
  type ScrapedClub,
  fetchPublic,
} from "@/lib/server/findings";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const refuse = (message: string, status = 400) => reply({ error: "invalid", message }, status);
const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

/** What the reviewer is looking at: a kind of finding, a search, and how many clubs are shown. */
// The queue to check holds what went through the whole method: a visit, then the reading by a
// model. « all », « sure », « check » and « aside » (off topic or kept aside) look inside it.
// « unread » is everything else: found by the engine, not read by a model yet. When « unread »
// is empty, the whole search has been through the method.
type Shelf = "all" | "sure" | "check" | "aside" | "unread";
type View = { bucket: Shelf; q: string; limit: number };
const wasRead = (f: { methods: string[] }) => f.methods.includes("ia");
const firstView: View = { bucket: "all", q: "", limit: 12 };
function viewOf(raw: unknown): View {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const bucket = ["sure", "check", "aside", "unread"].find((b) => b === v.bucket) as Shelf | undefined;
  const limit = Number(v.limit);
  return { bucket: bucket ?? "all", q: text(v.q, 80), limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 200) : 12 };
}

// The engine finds tens of thousands of contacts a day: the page works on the best of them
// (highest score first), read once and kept a few minutes, never on the whole queue.
const SLICE = 12_000;
const KEEP_MS = 3 * 60_000;
type Heavy = { at: number; clubs: ScrapedClub[]; pending: Finding[] };
let heavy: Heavy | null = null;
let loading: Promise<Heavy> | null = null;
async function heavyData() {
  if (heavy && Date.now() - heavy.at < KEEP_MS) return heavy;
  loading ??= (async () => {
    const admin = getAdmin();
    const [clubs, pages] = await Promise.all([
      everyRow<ScrapedClub>((from, to) => admin.from("scraped_clubs").select("*").order("name").order("club_key").range(from, to)),
      Promise.all(
        Array.from({ length: SLICE / 1000 }, (_, i) =>
          admin
            .from("contact_findings")
            .select("*")
            .eq("status", "pending")
            .order("score", { ascending: false })
            .order("id")
            .range(i * 1000, i * 1000 + 999),
        ),
      ),
    ]);
    const failed = pages.find((p) => p.error);
    if (failed?.error) throw failed.error;
    // What a model read is the queue to check: all of it is there, whatever its score.
    const read = await everyRow<Finding>((from, to) =>
      admin.from("contact_findings").select("*").eq("status", "pending").contains("methods", ["ia"]).order("id").range(from, to),
    );
    const best = pages.flatMap((p) => (p.data ?? []) as Finding[]);
    const have = new Set(read.map((f) => f.id));
    const fresh: Heavy = { at: Date.now(), clubs, pending: [...read, ...best.filter((f) => !have.has(f.id))] };
    heavy = fresh;
    return fresh;
  })().finally(() => {
    loading = null;
  });
  return loading;
}
/** A decision was taken on these findings: they leave the list kept in memory at once. */
function settled(ids: string[]) {
  if (!heavy) return;
  const gone = new Set(ids);
  heavy.pending = heavy.pending.filter((f) => !gone.has(f.id));
}
const plainText = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

async function queue(view: View = firstView) {
  const admin = getAdmin();
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const count = (status: string) =>
    admin.from("contact_findings").select("*", { count: "exact", head: true }).eq("status", status);
  const [{ clubs: clubList, pending: slice }, counted, offers, settings, gone, reported] = await Promise.all([
    heavyData(),
    Promise.all([
      count("pending"),
      count("approved"),
      count("rejected"),
      admin.from("contact_findings").select("*", { count: "exact", head: true }).gte("first_seen", monthAgo),
    ]),
    admin
      .from("opportunity_findings")
      .select("id, club_key, title, excerpt, date_text, source_url")
      .eq("status", "pending")
      .order("first_seen", { ascending: false })
      .limit(300),
    admin.from("scraper_settings").select("value").eq("key", "countries").maybeSingle(),
    // Published contacts their site stopped showing, two readable visits in a row.
    admin
      .from("contact_findings")
      .select("*")
      .eq("status", "approved")
      .gte("missed", 2)
      .order("missed", { ascending: false })
      .limit(200),
    // Contacts players say no longer answer.
    admin
      .from("contact_reports")
      .select("id, contact_id, note, created_at")
      .eq("status", "pending")
      .order("created_at")
      .limit(200),
  ]);
  const removals = await admin
    .from("removal_requests")
    .select("id, name, club, value, reply_email, message, created_at")
    .eq("status", "pending")
    .order("created_at")
    .limit(200);
  // Until the removal tables exist in the base, the rest of the queue still loads.
  if (removals.error) console.error(`removals: ${removals.error.code}`);
  const failed = [...counted, offers, settings, gone, reported].find((r) => r.error);
  if (failed?.error) throw failed.error;
  const clubs = { data: clubList };
  // A search reaches beyond the best of the queue: the clubs it names are read in full.
  const words = plainText(view.q).trim().split(/\s+/).filter(Boolean);
  const named = words.length ? clubList.filter((c) => words.every((w) => plainText(`${c.name} ${c.region} ${c.city ?? ""}`).includes(w))).slice(0, 40) : [];
  let pool = slice;
  if (named.length) {
    const extra = await admin
      .from("contact_findings")
      .select("*")
      .eq("status", "pending")
      .in("club_key", named.map((c) => c.club_key))
      .order("score", { ascending: false })
      .limit(1000);
    if (extra.error) throw extra.error;
    const known = new Set(slice.map((f) => f.id));
    pool = [...slice, ...((extra.data ?? []) as Finding[]).filter((f) => !known.has(f.id))];
  }
  // Sorted here, once: what is sure, what deserves a look, what is off topic, what is a duplicate.
  const byKey = new Map(clubList.map((c) => [c.club_key, c]));
  const twins = duplicatesOf(pool, (key) => byKey.get(key)?.name ?? key);
  const sorted: Record<string, { bucket: FindingBucket; why: string }> = {};
  const counts = { all: 0, sure: 0, check: 0, aside: 0, unread: 0 };
  const shelfOf = (f: Finding): Exclude<Shelf, "all"> =>
    !wasRead(f) ? "unread" : sorted[f.id].bucket === "sure" ? "sure" : sorted[f.id].bucket === "check" ? "check" : "aside";
  for (const f of pool) {
    const club = byKey.get(f.club_key);
    sorted[f.id] = findingBucket(f, { site: club?.site ?? "", agency: club?.origin === "agence", note: club?.note }, twins.get(f.id));
    counts[shelfOf(f)]++;
    if (wasRead(f)) counts.all++;
  }
  const offerKeys = new Set(view.bucket === "all" ? ((offers.data ?? []) as { club_key: string }[]).map((o) => o.club_key) : []);
  const inClub = new Map<string, Finding[]>();
  for (const f of pool) {
    if (view.bucket === "all" ? !wasRead(f) : shelfOf(f) !== view.bucket) continue;
    inClub.set(f.club_key, [...(inClub.get(f.club_key) ?? []), f]);
  }
  const namedKeys = new Set(named.map((c) => c.club_key));
  const groupKeys = [...new Set([...offerKeys, ...inClub.keys()])]
    .filter((key) => !words.length || namedKeys.has(key))
    .sort((a, b) => Number(offerKeys.has(b)) - Number(offerKeys.has(a)) || (inClub.get(b)?.length ?? 0) - (inClub.get(a)?.length ?? 0) || a.localeCompare(b));
  const shownKeys = groupKeys.slice(0, view.limit);
  // A big club can hold a hundred numbers: thirty at a time, the rest once these are settled.
  const PER_CLUB = 30;
  const pending = { data: shownKeys.flatMap((key) => (inClub.get(key) ?? []).slice(0, PER_CLUB)) };
  const hidden = Object.fromEntries(
    shownKeys.map((key) => [key, Math.max(0, (inClub.get(key)?.length ?? 0) - PER_CLUB)] as const).filter(([, n]) => n > 0),
  );
  const shownSorted = Object.fromEntries(pending.data.map((f) => [f.id, sorted[f.id]]));
  const rows = await contentRows(true);
  const catalogue = new Map<string, Club>();
  for (const c of builtInCatalogue().clubs) catalogue.set(c.id, c);
  for (const r of rows) if (r.kind === "club") catalogue.set(r.id, r.data as unknown as Club);
  const [pendingCount, approved, rejected, month] = counted.map((r) => r.count ?? 0);
  // The screen holds the best of what was not read: the true number is the whole queue's.
  counts.unread = Math.max(counts.unread, pendingCount - counts.all);
  const totals = { pending: pendingCount, approved, rejected, month };
  // The search follows tens of thousands of sites: the page gets the ones it shows (something
  // to check, added by hand, an agency) and a first screen of the others, with the totals.
  const every = clubs.data as ScrapedClub[];
  const needed = new Set<string>();
  for (const key of shownKeys) needed.add(key);
  for (const o of (offers.data ?? []) as { club_key: string }[]) needed.add(o.club_key);
  for (const g of (gone.data ?? []) as Finding[]) needed.add(g.club_key);
  // A club with a contact online stays in view, whatever the size of the list.
  const online = await everyRow<{ club_key: string }>((from, to) =>
    admin.from("contact_findings").select("club_key").eq("status", "approved").order("id").range(from, to),
  );
  for (const o of online) needed.add(o.club_key);
  let room = 300;
  const shown = every.filter(
    (c) => needed.has(c.club_key) || c.origin === "admin" || c.origin === "agence" || (c.status !== "listed" && room-- > 0),
  );
  const followed = every.filter((c) => c.status !== "listed");
  return {
    sites: {
      total: every.length,
      followed: followed.length,
      visited: followed.filter((c) => c.status !== "queued").length,
      blocked: every.filter((c) => c.status === "blocked" || c.status === "error").length,
      agencies: every.filter((c) => c.origin === "agence").length,
    },
    clubs: shown.map((c) => ({
      ...c,
      inCatalogue: catalogue.has(c.club_key),
      logo: catalogue.get(c.club_key)?.logo ?? null,
    })),
    findings: pending.data as Finding[],
    // What the sorting says of each finding shown, how many of each kind wait among the best
    // of the queue, and how many clubs match what the reviewer asked for.
    sorted: shownSorted,
    counts,
    groupTotal: groupKeys.length,
    hidden,
    slice: { read: slice.length, of: totals.pending },
    offers: offers.data ?? [],
    gone: gone.data as Finding[],
    reports: await describeReports(reported.data ?? []),
    removals: removals.data ?? [],
    players: await playerStats().catch(() => null),
    notices: await noticeBoard().catch(() => ({ ready: false, phoneOnly: 0, rows: [] })),
    countries: (settings.data?.value as string[] | undefined) ?? ["France"],
    allCountries: scraperCountries,
    totals,
  };
}

/** Who the players are, counted from what they said in their profile. No name leaves the base. */
async function playerStats() {
  const rows = await everyRow<{ position: string; level: string; region: string; goal: string; age: number | null; answers: Record<string, string> | null }>(
    (from, to) =>
      getAdmin()
        .from("player_profiles")
        .select("position, level, region, goal, age, answers")
        .order("user_id")
        .range(from, to),
  );
  const count = (values: string[]) => {
    const tally = new Map<string, number>();
    for (const v of values) if (v) tally.set(v, (tally.get(v) ?? 0) + 1);
    return [...tally].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([label, n]) => ({ label, n }));
  };
  const band = (age: number | null) =>
    age === null ? "" : age < 13 ? "Moins de 13 ans" : age <= 14 ? "13-14 ans" : age <= 16 ? "15-16 ans" : age <= 18 ? "17-18 ans" : age <= 21 ? "19-21 ans" : "22 ans et plus";
  return {
    total: rows.length,
    position: count(rows.map((r) => r.position || r.answers?.position || "")),
    level: count(rows.map((r) => r.level || r.answers?.level || "")),
    region: count(rows.map((r) => r.region)),
    age: count(rows.map((r) => band(r.age))),
    goal: count(rows.map((r) => r.answers?.goal || r.goal)),
  };
}

/** Each report with what the team needs to check it: who, where, and the coordinates sold. */
async function describeReports(rows: { id: string; contact_id: string; note: string; created_at: string }[]) {
  if (!rows.length) return [];
  const all = await serverCatalogue();
  return Promise.all(
    rows.map(async (r) => {
      const contact = all.contacts.find((c) => c.id === r.contact_id);
      const club = contact && all.clubs.find((c) => c.id === contact.clubId);
      const managed = await contentPrivate("contact", r.contact_id).catch(() => null);
      const secret = managed ?? contactSecret(r.contact_id);
      return {
        id: r.id,
        note: r.note,
        created_at: r.created_at,
        role: contact?.role ?? "Contact retiré du catalogue",
        club: club?.name ?? "",
        value: String(secret?.phone || secret?.email || ""),
        source: String(secret?.source ?? ""),
      };
    }),
  );
}

/** The review queue: sites followed by the scraper and contacts waiting for a decision. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    const p = new URL(request.url).searchParams;
    // « fresh » reads the queue again without waiting for the list in memory to age.
    if (p.get("fresh") === "1") heavy = null;
    return reply(await queue(viewOf({ bucket: p.get("bucket"), q: p.get("q") ?? "", limit: Number(p.get("limit") ?? 12) })));
  } catch (e) {
    console.error(`findings: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

/** The club of the catalogue a scraped club stands for, created when it is new. */
async function ensureClub(club: ScrapedClub, userId: string): Promise<Club | string> {
  const builtIn = builtInCatalogue().clubs.find((c) => c.id === club.club_key);
  const row = (await contentRows(true)).find((r) => r.kind === "club" && r.id === club.club_key);
  if (row) return { ...(row.data as unknown as Club), id: club.club_key };
  if (builtIn) return builtIn;
  const checked = checkContent(
    "club",
    club.club_key,
    {
      name: club.name,
      // Open sources do not always say the region: the country stands in until the team sets it.
      region: club.region || club.country || "France",
      city: club.city ?? "",
      country: club.country || "France",
      categories: [],
      logo: "",
      ...(club.origin === "agence" ? { kind: "agency", championships: [] } : {}),
    },
    undefined,
  );
  if (!checked.ok) return checked.error;
  const { error } = await getAdmin().from("content_items").insert({
    kind: "club",
    id: club.club_key,
    data: checked.data,
    updated_by: userId,
  });
  if (error) throw error;
  return checked.data as unknown as Club;
}

/** Downloads the logo found on the club's site and stores a clean copy of it. */
async function storeLogo(url: URL, clubKey: string): Promise<string | null> {
  const response = await fetchPublic(url, { headers: { "user-agent": "NextMoveBot/1.0 (+https://nextmoov.fr)" } });
  if (!response?.ok || !/^image\//i.test(response.headers.get("content-type") ?? "")) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 5_000_000) return null;
  const { default: sharp } = await import("sharp");
  const image = sharp(bytes, { limitInputPixels: 25_000_000 });
  const meta = await image.metadata();
  if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < 32) return null;
  // Re-encoding drops scripts an SVG could carry and any metadata.
  const webp = await image
    .resize(192, 192, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .webp({ quality: 82 })
    .toBuffer();
  const path = `clubs/${clubKey}-${randomUUID().slice(0, 8)}.webp`;
  const { error } = await getAdmin()
    .storage.from("content")
    .upload(path, webp, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw error;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/content/${path}`;
}

/**
 * Publishes one finding as a contact of its club. Returns why it cannot be, or null when done.
 * The club (or the agency) is created on the way when it is new.
 */
async function approveFinding(
  finding: Finding & { scraped_clubs: ScrapedClub },
  role: string,
  name: string,
  userId: string,
  stamp: { reviewed_at: string; reviewed_by: string },
  /** Clubs already looked up by this request. */
  clubsSeen?: Map<string, Club | string>,
): Promise<string | null> {
  if (finding.status === "approved") return null;
  const admin = getAdmin();
  const scraped = finding.scraped_clubs;
  const agency = scraped.origin === "agence";
  // At an agency every contact is an agent: the rules that sort a club's staff do not apply.
  const kind = agency
    ? { role: role.slice(0, 80) || "Agent sportif", character: "director" as const, general: false }
    : classifyRole(role || "club");
  if (!kind) return "Cette fonction ne concerne pas le recrutement d’un joueur (trésorier, presse, partenariats…).";
  const club = clubsSeen?.get(scraped.club_key) ?? (await ensureClub(scraped, userId));
  clubsSeen?.set(scraped.club_key, club);
  if (typeof club === "string") return club;
  const f = finding;
  const offer = agency ? { tier: "classic" as const, cost: 1 } : contactOffer(kind, f.kind, false);
  const email = f.kind === "email" ? f.value : "";
  const phone = f.kind === "phone" ? f.value : "";
  const contactId = `${f.club_key}--${createHash("sha256")
    .update(`${kind.role}|${email}|${phone}`)
    .digest("hex")
    .slice(0, 6)}`.slice(0, 64);
  const checked = checkContent(
    "contact",
    contactId,
    {
      clubId: f.club_key,
      role: kind.role,
      character: kind.character,
      tier: offer.tier,
      cost: offer.cost || 1,
      channel: f.kind,
      category: agency ? "" : roleCategory(kind.role),
      level: "",
      region: club.region,
    },
    { name, email, phone, source: f.source_url },
  );
  if (!checked.ok) return checked.error;
  const { error: saveError } = await admin.from("content_items").upsert({
    kind: "contact",
    id: contactId,
    data: checked.data,
    private: checked.private,
    updated_at: stamp.reviewed_at,
    updated_by: userId,
  });
  if (saveError) throw saveError;
  const { error } = await admin
    .from("contact_findings")
    .update({ status: "approved", contact_id: contactId, ...stamp })
    .eq("id", f.id);
  if (error) throw error;
  return null;
}

/** Approves or rejects a contact, adds a site to follow, or takes a club's logo. */
export async function POST(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return refuse("Demande illisible.");
  }
  const admin = getAdmin();
  const stamp = { reviewed_at: new Date().toISOString(), reviewed_by: user.id };
  // The answer shows the same screen the reviewer was on: same kind, same search, same length.
  const view = viewOf(body?.view);
  try {
    const action = body?.action;
    if (action === "add-site") {
      const name = text(body.name, 80);
      const site = publicUrl(body.site);
      const key = slug(name);
      if (name.length < 2 || !key || key.length > 64) return refuse("Nom du club : champ obligatoire.");
      if (!site) return refuse("Site : une adresse web complète, par exemple https://www.monclub.fr.");
      const { error } = await admin.from("scraped_clubs").upsert({
        club_key: key,
        name,
        region: text(body.region, 60),
        site: site.href,
        host: site.hostname.toLowerCase().replace(/^www\./, ""),
        // « agence » : an agents' agency, published under Agents and never as a club.
        origin: body.kind === "agency" ? "agence" : "admin",
        status: "queued",
        last_crawl: null,
      });
      if (error) throw error;
      heavy = null;
      return reply(await queue(view));
    }

    if (action === "set-countries") {
      const chosen = scraperCountries.filter(
        (c) => Array.isArray(body.countries) && body.countries.includes(c),
      );
      if (!chosen.length) return refuse("Garde au moins un pays.");
      const { error } = await admin
        .from("scraper_settings")
        .upsert({ key: "countries", value: chosen, updated_at: stamp.reviewed_at });
      if (error) throw error;
      return reply(await queue(view));
    }

    if (action === "use-logo") {
      const { data: club, error } = await admin
        .from("scraped_clubs")
        .select("*")
        .eq("club_key", text(body.club_key, 64))
        .maybeSingle();
      if (error) throw error;
      const url = publicUrl(club?.logo_url);
      if (!club || !url) return refuse("Aucun logo trouvé pour ce club.", 404);
      const target = await ensureClub(club as ScrapedClub, user.id);
      if (typeof target === "string") return refuse(target);
      const logo = await storeLogo(url, club.club_key).catch(() => null);
      if (!logo) return refuse("Ce logo n’a pas pu être récupéré. Importe-le depuis la fiche du club.");
      const { error: saveError } = await admin.from("content_items").upsert({
        kind: "club",
        id: club.club_key,
        data: { ...target, id: club.club_key, logo },
        updated_at: stamp.reviewed_at,
        updated_by: user.id,
      });
      if (saveError) throw saveError;
      forgetContent();
      return reply(await queue(view));
    }

    // Someone listed asks to be taken out: the team checked the request, the coordinate goes everywhere.
    if (action === "removal-do" || action === "removal-refuse") {
      const { data: asked, error } = await admin
        .from("removal_requests")
        .select("*")
        .eq("id", text(body.id, 40))
        .eq("status", "pending")
        .maybeSingle();
      if (error) throw error;
      if (!asked) return refuse("Cette demande a déjà été traitée. Recharge la page.", 404);
      let removed = 0;
      if (action === "removal-do") {
        const coordinate = readCoordinate(text(body.value, 200) || asked.value);
        if (!coordinate)
          return refuse("Ce numéro ou cet e-mail n’est pas lisible. Corrige-le dans le champ avant de retirer.");
        removed = await removeCoordinate(coordinate, "form", user.id);
      }
      const { error: saveError } = await admin
        .from("removal_requests")
        .update({
          status: action === "removal-do" ? "done" : "refused",
          // The coordinate itself is not kept once the request is closed.
          value: "",
          removed,
          ...stamp,
        })
        .eq("id", asked.id);
      if (saveError) throw saveError;
      return reply({ ...(await queue(view)), removed });
    }
    // The team takes a coordinate out by itself, after a request received by e-mail or phone.
    if (action === "removal-direct") {
      const coordinate = readCoordinate(text(body.value, 200));
      if (!coordinate) return refuse("Ce numéro ou cet e-mail n’est pas lisible.");
      const removed = await removeCoordinate(coordinate, "admin", user.id);
      return reply({ ...(await queue(view)), removed });
    }

    // A reported contact: the Move goes back to the player, or the contact is confirmed.
    if (action === "report-refund" || action === "report-refuse") {
      const { data: report, error } = await admin
        .from("contact_reports")
        .select("*")
        .eq("id", text(body.id, 40))
        .eq("status", "pending")
        .maybeSingle();
      if (error) throw error;
      if (!report) return refuse("Ce signalement a déjà été traité. Recharge la page.", 404);
      if (action === "report-refund") {
        const { data: bought, error: boughtError } = await admin
          .from("purchases")
          .select("moves")
          .eq("user_id", report.user_id)
          .eq("item_type", "contact")
          .eq("item_id", report.contact_id)
          .maybeSingle();
        if (boughtError) throw boughtError;
        const refund = await admin.rpc("refund_purchase", {
          p_user: report.user_id,
          p_type: "contact",
          p_id: report.contact_id,
          p_reference: `report:${report.id}`,
        });
        if (refund.error) throw refund.error;
        // A contact that came with the subscription cost nothing: the player still gets one Move.
        if (bought && bought.moves === 0) {
          const gift = await admin.rpc("credit_moves", {
            p_user: report.user_id,
            p_amount: CONTACT_MOVES,
            p_kind: "refund",
            p_reference: `report-gift:${report.id}`,
            p_label: "Remboursement : contact inclus qui ne répondait plus",
          });
          if (gift.error) throw gift.error;
        }
      }
      const { error: saveError } = await admin
        .from("contact_reports")
        .update({ status: action === "report-refund" ? "refunded" : "refused", ...stamp })
        .eq("id", report.id);
      if (saveError) throw saveError;
      return reply(await queue(view));
    }

    // An announcement is either turned into an opportunity by the team, or set aside.
    if (action === "offer-done" || action === "offer-ignore") {
      const { error } = await admin
        .from("opportunity_findings")
        .update({ status: action === "offer-done" ? "approved" : "rejected", ...stamp })
        .eq("id", text(body.id, 40));
      if (error) throw error;
      return reply(await queue(view));
    }

    // Several findings at once: the team validates what the sorting calls sure, or clears
    // what is off topic. Each one goes through the same checks as a single validation.
    if (action === "approve-many" || action === "reject-many") {
      const ids = (Array.isArray(body.ids) ? body.ids : [])
        .filter((v): v is string => typeof v === "string" && /^[\w-]{1,40}$/.test(v))
        .slice(0, 60);
      if (!ids.length) return refuse("Aucun contact sélectionné.");
      if (action === "reject-many") {
        const { error } = await admin
          .from("contact_findings")
          .update({ status: "rejected", ...stamp })
          .in("id", ids)
          .eq("status", "pending");
        if (error) throw error;
        settled(ids);
        return reply({ ...(await queue(view)), batch: { done: ids.length, skipped: 0 } });
      }
      const { data: many, error: manyError } = await admin
        .from("contact_findings")
        .select("*, scraped_clubs(*)")
        .in("id", ids)
        .eq("status", "pending");
      if (manyError) throw manyError;
      let done = 0;
      let skipped = 0;
      const approved: string[] = [];
      // The club of a batch is looked up once, not once per contact.
      const clubsSeen = new Map<string, Club | string>();
      for (const one of (many ?? []) as (Finding & { scraped_clubs: ScrapedClub })[]) {
        const refusal = await approveFinding(one, one.role_raw ?? "", one.person_name ?? "", user.id, stamp, clubsSeen);
        if (refusal) skipped++;
        else {
          done++;
          approved.push(one.id);
        }
      }
      settled(approved);
      skipped += ids.length - (many?.length ?? 0);
      forgetContent();
      forgetPublished();
      return reply({ ...(await queue(view)), batch: { done, skipped } });
    }

    const id = text(body.id, 40);
    const { data: finding, error: findError } = await admin
      .from("contact_findings")
      .select("*, scraped_clubs(*)")
      .eq("id", id)
      .maybeSingle();
    if (findError) throw findError;
    if (!finding) return refuse("Ce contact n’est plus dans la file. Recharge la page.", 404);

    // A published contact its site no longer shows: kept after a check, or taken out of the app.
    if (action === "keep" || action === "retire") {
      if (finding.status !== "approved") return refuse("Ce contact n’est pas publié.");
      if (action === "retire" && finding.contact_id) {
        const { error } = await admin
          .from("content_items")
          .update({ hidden: true, updated_at: stamp.reviewed_at, updated_by: user.id })
          .eq("kind", "contact")
          .eq("id", finding.contact_id);
        if (error) throw error;
        forgetContent();
      }
      const { error } = await admin
        .from("contact_findings")
        .update(action === "keep" ? { missed: 0 } : { status: "rejected", missed: 0, ...stamp })
        .eq("id", id);
      if (error) throw error;
      return reply(await queue(view));
    }

    if (action === "reject" || action === "restore") {
      const { error } = await admin
        .from("contact_findings")
        .update({ status: action === "reject" ? "rejected" : "pending", ...stamp })
        .eq("id", id)
        .neq("status", "approved");
      if (error) throw error;
      // A rejection leaves the list at once; a contact taken back is read again with the rest.
      if (action === "reject") settled([id]);
      else heavy = null;
      return reply(await queue(view));
    }

    if (action === "approve") {
      const refusal = await approveFinding(finding as Finding & { scraped_clubs: ScrapedClub }, text(body.role, 120), text(body.name, 120), user.id, stamp);
      if (refusal) return refuse(refusal);
      settled([id]);
      forgetContent();
      forgetPublished();
      return reply(await queue(view));
    }

    if (action === "notices-send") {
      const board = await noticeBoard();
      if (!board.ready) return refuse("L’envoi d’e-mails n’est pas configuré sur le serveur.");
      const open = new Set(board.rows.filter((r) => r.status === "todo" || r.status === "failed").map((r) => r.id));
      const ids = (Array.isArray(body.ids) ? body.ids : []).filter((v): v is string => typeof v === "string" && open.has(v));
      if (!ids.length) return refuse("Aucun contact sélectionné à informer.");
      if (ids.length > 40) return refuse("Sélectionne 40 contacts au plus par envoi.");
      let sent = 0;
      let failed = 0;
      for (const contactId of ids) {
        const result = await sendNotice(contactId);
        if (result === "sent") sent++;
        else if (result === "failed") failed++;
      }
      return reply({ ...(await queue(view)), noticed: { sent, failed } });
    }
    return refuse("Action inconnue.");
  } catch (e) {
    console.error(`findings: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
