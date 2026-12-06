import { slug } from "@/lib/contact-rules";
import { everyRow, getAdmin } from "@/lib/server/admin";
import { scraperCountries } from "@/lib/scraper-countries";
import { engineControl, noteEngine, setEngineBeat, setEngineControl } from "@/lib/server/engine";
import { optedOut } from "@/lib/server/removals";
import {
  cleanValue,
  findingId,
  hostOf,
  publicUrl,
  publishedValues,
  scraperRefusal,
} from "@/lib/server/findings";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
const STATUSES = ["ok", "empty", "blocked", "error"];
// « ia »: a model read the function. « accord »: two readings out of three gave the same one.
const METHODS = ["tel_mailto", "jsonld", "regex", "osm", "pdf", "search", "ia", "accord", "base"];


/**
 * Queues the contacts found for one club. Published or already judged values
 * are not proposed again. After a visit that read the site (`readable`), every
 * value the site no longer shows is counted as missed once more.
 */
async function storeFindings(key: string, raws: unknown, readable = false) {
  const admin = getAdmin();
  const published = await publishedValues();
  const list = Array.isArray(raws) ? raws.slice(0, 200) : [];
  const { data: stored, error: storedError } = await admin
    .from("contact_findings")
    .select("id, status, missed, methods")
    .eq("club_key", key);
  if (storedError) throw storedError;
  const status = new Map((stored ?? []).map((r) => [r.id, r.status as string]));
  let added = 0;
  let skipped = 0;
  const present = new Set<string>();
  const now = new Date().toISOString();
  for (const raw of list as Record<string, unknown>[]) {
    const kind = raw?.kind === "phone" ? "phone" : raw?.kind === "email" ? "email" : null;
    const value = cleanValue(kind, raw?.value);
    const source = publicUrl(raw?.source_url);
    if (!kind || !value || !source) {
      skipped++;
      continue;
    }
    // The founders only sell mobile numbers (decision of 2026-12-01): a landline or a fax is never kept.
    // France by its prefix; abroad the engine reads the country's numbering plan.
    const mobile = kind === "phone" && (/^0[67]/.test(value) || raw.mobile === true);
    if (kind === "phone" && !mobile) {
      skipped++;
      continue;
    }
    const id = findingId(key, value);
    const seen = status.get(id);
    if (seen) present.add(id);
    if (published.has(value) || (await optedOut(value))) {
      skipped++;
      continue;
    }
    const facts = {
      person_name: text(raw.person_name, 120),
      role_raw: text(raw.role_raw, 120),
      source_url: source.href,
      methods: (Array.isArray(raw.methods) ? raw.methods : []).filter((m) =>
        METHODS.includes(m as string),
      ),
      score: typeof raw.score === "number" ? Math.max(0, Math.min(1, raw.score)) : 0,
      last_seen: now,
      mobile,
    };
    if (!seen) {
      const { error } = await admin.from("contact_findings").insert({
        id,
        club_key: key,
        kind,
        value,
        ...facts,
      });
      if (error) throw error;
      added++;
      // A decision already taken stands: only note that the value is still there.
    } else if (seen === "pending") {
      const { error } = await admin.from("contact_findings").update(facts).eq("id", id);
      if (error) throw error;
    }
  }
  // Still on the site: a decision already taken stands, the value is only noted as seen.
  if (present.size) {
    const { error } = await admin
      .from("contact_findings")
      .update({ last_seen: now, missed: 0 })
      .in("id", [...present]);
    if (error) throw error;
  }
  if (readable) {
    // Values an open source gave were never on the site: their absence says nothing.
    const gone = new Map<number, string[]>();
    for (const r of stored ?? []) {
      const fromSite = (r.methods as string[]).some((m) => m !== "osm");
      if (present.has(r.id) || r.status === "rejected" || !fromSite) continue;
      gone.set(r.missed + 1, [...(gone.get(r.missed + 1) ?? []), r.id]);
    }
    for (const [missed, ids] of gone) {
      const { error } = await admin.from("contact_findings").update({ missed }).in("id", ids);
      if (error) throw error;
    }
  }
  return { added, skipped };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e7 ? v : null);
/** What the engine says of its readings today: dollars, ceiling, and why it stopped. */
function aiOf(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  const usd = num(r.usd);
  const limit = num(r.limit);
  if (usd === null || limit === null) return {};
  const blocked = (["key", "credit", "budget"] as const).find((b) => b === r.blocked);
  return { ai: { usd, limit, ...(blocked ? { blocked } : {}) } };
}
/** How far each country is read. Only countries the engine targets, capped. */
function progressOf(raw: unknown) {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, { read: number; total: number }> = {};
  for (const country of scraperCountries) {
    const p = (raw as Record<string, unknown>)[country] as Record<string, unknown> | undefined;
    const read = num(p?.read);
    const total = num(p?.total);
    if (read !== null && total !== null) out[country] = { read, total };
  }
  return Object.keys(out).length ? { progress: out } : {};
}

/** The sites the scraper has to visit. */
export async function GET(request: Request) {
  const refused = scraperRefusal(request);
  if (refused) return refused;
  // The light read: what /admin asks, without the list of sites. The engine makes it every minute.
  if (new URL(request.url).searchParams.get("control") === "1") {
    try {
      return reply({ control: await engineControl() });
    } catch {
      return reply({ error: "service_unavailable" }, 503);
    }
  }
  type Row = { club_key: string } & Record<string, unknown>;
  let data: Row[] = [];
  let error: unknown = null;
  try {
    data = await everyRow<Row>((from, to) =>
      getAdmin()
        .from("scraped_clubs")
        .select("club_key, name, region, country, site, status, last_crawl, visits, origin, note")
        .neq("status", "listed")
        .order("club_key")
        .range(from, to),
    );
  } catch (e) {
    error = e;
  }
  // What decides how soon a site is visited again: a recent announcement, a published contact.
  const recent = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const keysOf = (rows: { club_key: string }[]) => ({ data: rows, error: null as unknown });
  const [announcing, publishing, fromBase] = await Promise.all([
    everyRow<{ club_key: string }>((from, to) =>
      getAdmin().from("opportunity_findings").select("club_key").gte("last_seen", recent).order("id").range(from, to),
    ).then(keysOf, (e) => ({ data: [], error: e as unknown })),
    everyRow<{ club_key: string }>((from, to) =>
      getAdmin().from("contact_findings").select("club_key").eq("status", "approved").order("id").range(from, to),
    ).then(keysOf, (e) => ({ data: [], error: e as unknown })),
    // Clubs whose contacts came from the founders' own databases: the engine reads them last.
    everyRow<{ club_key: string }>((from, to) =>
      getAdmin().from("contact_findings").select("club_key").contains("methods", ["base"]).order("id").range(from, to),
    ).then(keysOf, (e) => ({ data: [], error: e as unknown })),
  ]);
  const settings = await getAdmin()
    .from("scraper_settings")
    .select("value")
    .eq("key", "countries")
    .maybeSingle();
  if (error || settings.error || announcing.error || publishing.error || fromBase.error)
    return reply({ error: "service_unavailable" }, 503);
  const offers = new Set(announcing.data.map((r) => r.club_key as string));
  const published = new Set(publishing.data.map((r) => r.club_key as string));
  const base = new Set(fromBase.data.map((r) => r.club_key as string));
  const control = await engineControl().catch(() => null);
  return reply({
    clubs: data.map((c) => ({
      ...c,
      offers: offers.has(c.club_key),
      published: published.has(c.club_key),
      base: base.has(c.club_key),
    })),
    countries: control?.countries ?? ["France"],
    control,
  });
}

/**
 * The single entry of the scraper: one club, what its visit gave, and the
 * contacts found. Everything lands in the review queue; nothing is published.
 */
export async function POST(request: Request) {
  const refused = scraperRefusal(request);
  if (refused) return refused;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  // What the engine is doing, for the « Moteur » tab of /admin.
  if (body?.beat && typeof body.beat === "object") {
    const beat = body.beat as Record<string, unknown>;
    const state = ["visiting", "idle", "paused", "discovering"].find((v) => v === beat.state);
    if (!state) return reply({ error: "bad_request" }, 400);
    try {
      await setEngineBeat({
        state: state as "visiting" | "idle" | "paused" | "discovering",
        ...(text(beat.club, 64) ? { club: text(beat.club, 64) } : {}),
        ...(Number.isInteger(beat.due) ? { due: beat.due as number } : {}),
        ...aiOf(beat.ai),
        ...progressOf(beat.progress),
      });
      if (beat.discovered === true) await setEngineControl({ discoverNow: false });
      if (beat.event && typeof beat.event === "object") {
        const e = beat.event as Record<string, unknown>;
        await noteEngine({
          discover: text(e.discover, 60),
          ...(Number.isInteger(e.known) ? { known: e.known as number } : {}),
          ...(Number.isInteger(e.added) ? { added: e.added as number } : {}),
          ...(Number.isInteger(e.contacts) ? { contacts: e.contacts as number } : {}),
          ...(text(e.error, 80) ? { error: text(e.error, 80) } : {}),
        });
      }
      return reply({ ok: true });
    } catch {
      return reply({ error: "service_unavailable" }, 503);
    }
  }
  if (Array.isArray(body?.discovered)) return discovered(body.discovered.slice(0, 500));
  const club = (body?.club ?? {}) as Record<string, unknown>;
  const crawl = (body?.crawl ?? null) as Record<string, unknown> | null;
  const name = text(club.name, 80);
  const key = slug(text(club.key, 64) || name);
  if (!key || key.length > 64) return reply({ error: "bad_club" }, 400);
  const admin = getAdmin();
  try {
    const { data: existing, error: readError } = await admin
      .from("scraped_clubs")
      .select("club_key, visits, origin")
      .eq("club_key", key)
      .maybeSingle();
    if (readError) throw readError;
    const site = publicUrl(club.site);
    if (!existing) {
      if (!name || !site) return reply({ error: "bad_club" }, 400);
      const { error } = await admin.from("scraped_clubs").insert({
        club_key: key,
        name,
        region: text(club.region, 60),
        site: site.href,
        host: hostOf(site),
      });
      if (error) throw error;
    }
    if (crawl) {
      const logo = publicUrl(crawl.logo_url);
      const { error } = await admin
        .from("scraped_clubs")
        .update({
          status: STATUSES.includes(crawl.status as string) ? crawl.status : "error",
          pages: Number.isInteger(crawl.pages) ? Math.min(crawl.pages as number, 1000) : 0,
          platform: text(crawl.platform, 30) || null,
          note: text(crawl.note, 200),
          ...(logo ? { logo_url: logo.href } : {}),
          last_crawl: new Date().toISOString(),
          visits: ((existing?.visits as number | undefined) ?? 0) + 1,
          // A site the search found by itself and whose home page presents an agents' agency.
          ...(crawl.agency === true && ["liens", "serper", "footeo"].includes((existing?.origin as string) ?? "")
            ? { origin: "agence" }
            : {}),
        })
        .eq("club_key", key);
      if (error) throw error;
    }

    // Three pages read is a real visit; fewer says too little about what the site no longer shows.
    const readable =
      Boolean(crawl) &&
      ["ok", "empty"].includes(crawl!.status as string) &&
      Number.isInteger(crawl!.pages) &&
      (crawl!.pages as number) >= 3;
    const { added, skipped } = await storeFindings(key, body.findings, readable);
    const now = new Date().toISOString();
    // Announcements of detections and trials noticed on the site.
    const offers = Array.isArray(body.offers) ? body.offers.slice(0, 20) : [];
    let announced = 0;
    for (const raw of offers as Record<string, unknown>[]) {
      const title = text(raw?.title, 140);
      const source = publicUrl(raw?.source_url);
      if (title.length < 8 || !source) continue;
      const id = findingId(key, `offer:${title.toLowerCase()}`);
      const { data: seen, error: seenError } = await admin
        .from("opportunity_findings")
        .select("id")
        .eq("id", id)
        .maybeSingle();
      if (seenError) throw seenError;
      const { error } = seen
        ? await admin.from("opportunity_findings").update({ last_seen: now }).eq("id", id)
        : await admin.from("opportunity_findings").insert({
            id,
            club_key: key,
            title,
            excerpt: text(raw.excerpt, 400),
            date_text: text(raw.date_text, 40),
            source_url: source.href,
          });
      if (error) throw error;
      if (!seen) announced++;
    }
    if (crawl) {
      // The journal of /admin, and the club leaves the « visit first » list once it has been seen.
      await noteEngine({
        club: key,
        status: STATUSES.includes(crawl.status as string) ? (crawl.status as string) : "error",
        pages: Number.isInteger(crawl.pages) ? (crawl.pages as number) : 0,
        found: Array.isArray(body.findings) ? body.findings.length : 0,
        added,
        offers: announced,
        note: text(crawl.note, 120),
      }).catch(() => {});
      const control = await engineControl().catch(() => null);
      if (control?.priority.includes(key))
        await setEngineControl({ priority: control.priority.filter((k) => k !== key) }).catch(() => {});
    }
    return reply({ club: key, added, skipped, ...(offers.length ? { announced } : {}) });
  } catch (e) {
    console.error(`ingest: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

/**
 * Clubs an open source knows: each new one joins the list of sites to visit.
 * A club already followed, under this name or on this site, is left as it is.
 */
async function discovered(list: Record<string, unknown>[]) {
  const admin = getAdmin();
  try {
    const known = await everyRow<{ club_key: string; host: string | null }>((from, to) =>
      admin.from("scraped_clubs").select("club_key, host").order("club_key").range(from, to),
    );
    const keys = new Set((known ?? []).map((r) => r.club_key as string));
    const hosts = new Set((known ?? []).map((r) => r.host as string).filter(Boolean));
    let added = 0;
    let contacts = 0;
    for (const raw of list) {
      const name = text(raw?.name, 80);
      const site = publicUrl(raw?.site);
      const country = scraperCountries.find((c) => c === raw?.country);
      // Where the site was met: an open database, Footeo's index, a link on a visited site, a web search.
      const origin = ["osm", "footeo", "liens", "serper", "agence"].find((o) => o === raw?.origin) ?? "wikidata";
      // Without a site of its own, the club is only listed, with the contacts its source gives.
      const listed = raw?.listed === true;
      let key = slug(name);
      if (name.length < 2 || !key || key.length > 64 || !site || !country) continue;
      const host = hostOf(site);
      if (!listed && hosts.has(host)) continue;
      if (keys.has(key)) {
        if (listed) continue;
        // Same name, other site: two clubs. The town tells them apart.
        key = slug(`${name} ${text(raw.city, 40)}`).slice(0, 64);
        if (!key || keys.has(key)) continue;
      }
      const { error: insertError } = await admin.from("scraped_clubs").insert({
        club_key: key,
        name,
        region: text(raw.region, 60),
        city: text(raw.city, 60),
        country,
        site: site.href,
        host: listed ? null : host,
        origin,
        status: listed ? "listed" : "queued",
      });
      if (insertError) throw insertError;
      keys.add(key);
      if (!listed) hosts.add(host);
      added++;
      if (Array.isArray(raw.findings)) contacts += (await storeFindings(key, raw.findings)).added;
    }
    return reply({ added, contacts });
  } catch (e) {
    console.error(`ingest: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
