import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getAdmin } from "./admin";

/**
 * Where visitors come from, measured by the site itself. No cookie, nothing stored on the
 * visitor's device, no name and no address kept: only counts per day. A visitor is told from
 * another by a fingerprint of the day, made with a secret that never leaves the server's memory
 * and changes at each start, so nobody can be followed from one day to the next.
 * Counts live in `scraper_settings` (key « traffic »): one line per day, 400 days kept.
 */
export type TrafficDay = {
  day: string;
  views: number;
  visitors: number;
  /** Visits by where they came from: « Google », « Instagram », « Accès direct »… */
  sources: Record<string, number>;
  pages: Record<string, number>;
  /** Visits by campaign name (utm_campaign), when a link carried one. */
  campaigns: Record<string, number>;
  /** Visitors who reached each step of the way in: vente, parcours, acces, compte, paye. */
  steps: Record<string, number>;
};
export type Hit = { path: string; query: string; referrer: string; host: string };

const KEEP_DAYS = 400;
const emptyDay = (day: string): TrafficDay => ({ day, views: 0, visitors: 0, sources: {}, pages: {}, campaigns: {}, steps: {} });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

// What happened since the last write, and who was already counted today.
let pending = emptyDay(today());
const seen = { day: pending.day, visitors: new Set<string>(), steps: new Map<string, Set<string>>() };
const salt = randomBytes(16).toString("hex");
let lastFlush = 0;
let flushing: Promise<void> | null = null;

const SEARCH = /(^|\.)(google|bing|duckduckgo|qwant|ecosia|yahoo|brave|startpage|yandex)\./;
const NAMES: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\./, "Bing"],
  [/(^|\.)(duckduckgo|qwant|ecosia|yahoo|brave|startpage|yandex)\./, "Autres moteurs de recherche"],
  [/(^|\.)(instagram\.com)$/, "Instagram"],
  [/(^|\.)(tiktok\.com)$/, "TikTok"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "Facebook"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "X (Twitter)"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(snapchat\.com)$/, "Snapchat"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(t\.me|telegram\.org)$/, "Telegram"],
];
const TAGS: Record<string, string> = {
  ig: "Instagram", instagram: "Instagram", tiktok: "TikTok", tt: "TikTok", fb: "Facebook", facebook: "Facebook",
  google: "Google", youtube: "YouTube", yt: "YouTube", snap: "Snapchat", snapchat: "Snapchat", whatsapp: "WhatsApp",
  x: "X (Twitter)", twitter: "X (Twitter)", linkedin: "LinkedIn", email: "E-mail", mail: "E-mail", newsletter: "E-mail",
};
const clean = (v: string | null, max: number) => (v ?? "").toLowerCase().replace(/[^a-z0-9 _.-]/g, "").trim().slice(0, max);

/** Where a visit came from: the tag of the link first, the site it left otherwise. Null inside the site. */
export function sourceOf(hit: Hit): string | null {
  const params = new URLSearchParams(hit.query);
  const tag = clean(params.get("utm_source"), 30);
  if (tag) return TAGS[tag] ?? tag.charAt(0).toUpperCase() + tag.slice(1);
  let from = "";
  try {
    from = hit.referrer ? new URL(hit.referrer).hostname.toLowerCase().replace(/^www\./, "") : "";
  } catch {}
  if (!from) return "Accès direct";
  if (from === hit.host.toLowerCase().replace(/^www\./, "")) return null;
  for (const [pattern, name] of NAMES) if (pattern.test(from)) return name;
  return SEARCH.test(from) ? "Autres moteurs de recherche" : from.slice(0, 40);
}

/** The step of the way in a page stands for, if any. */
export function stepOf(path: string, query: string): string | null {
  if (path === "/") return "vente";
  if (path.startsWith("/decouvrir")) return new URLSearchParams(query).get("etape") === "acces" ? "acces" : "parcours";
  if (path.startsWith("/connexion")) return "compte";
  if (path.startsWith("/bienvenue")) return "paye";
  return null;
}

const bump = (map: Record<string, number>, key: string, cap: number) => {
  if (key in map || Object.keys(map).length < cap) map[key] = (map[key] ?? 0) + 1;
};

/** Counts one page seen. Never throws: measuring must not break a page. */
export function recordHit(hit: Hit, who: { ip: string; agent: string }) {
  const day = today();
  if (pending.day !== day) {
    void flush(true);
    pending = emptyDay(day);
  }
  if (seen.day !== day) {
    seen.day = day;
    seen.visitors.clear();
    seen.steps.clear();
  }
  const path = hit.path.replace(/\/+$/, "/").slice(0, 80) || "/";
  const visitor = createHash("sha256").update(`${salt}|${day}|${who.ip}|${who.agent}`).digest("base64url").slice(0, 16);
  pending.views++;
  bump(pending.pages, path, 80);
  const fresh = !seen.visitors.has(visitor);
  if (fresh) {
    seen.visitors.add(visitor);
    pending.visitors++;
  }
  // A visit is counted once, where it begins: arriving from elsewhere, or a first page today.
  const source = sourceOf(hit);
  if (source && (fresh || source !== "Accès direct")) {
    bump(pending.sources, source, 60);
    const campaign = clean(new URLSearchParams(hit.query).get("utm_campaign"), 40);
    if (campaign) bump(pending.campaigns, campaign, 60);
  }
  const step = stepOf(path, hit.query);
  if (step) {
    const reached = seen.steps.get(step) ?? new Set<string>();
    if (!reached.has(visitor)) {
      reached.add(visitor);
      seen.steps.set(step, reached);
      pending.steps[step] = (pending.steps[step] ?? 0) + 1;
    }
  }
  if (Date.now() - lastFlush > 30_000) void flush();
}

const add = (into: Record<string, number>, from: Record<string, number>) => {
  for (const [key, n] of Object.entries(from)) into[key] = (into[key] ?? 0) + n;
};
function merge(stored: TrafficDay[], extra: TrafficDay): TrafficDay[] {
  const days = new Map(stored.map((d) => [d.day, d]));
  const day = days.get(extra.day) ?? emptyDay(extra.day);
  day.views += extra.views;
  day.visitors += extra.visitors;
  add(day.sources, extra.sources);
  add(day.pages, extra.pages);
  add(day.campaigns, extra.campaigns);
  add(day.steps, extra.steps);
  days.set(extra.day, day);
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-KEEP_DAYS);
}
async function stored(): Promise<TrafficDay[]> {
  const { data, error } = await getAdmin().from("scraper_settings").select("value").eq("key", "traffic").maybeSingle();
  if (error) throw error;
  return ((data?.value as { days?: TrafficDay[] } | null)?.days ?? []).map((d) => ({ ...emptyDay(d.day), ...d }));
}

/** Writes what was counted since the last time. One writer at a time. */
async function flush(force = false) {
  if (flushing) return flushing;
  if (!pending.views && !force) return;
  const batch = pending;
  pending = emptyDay(batch.day);
  lastFlush = Date.now();
  flushing = (async () => {
    try {
      const days = merge(await stored(), batch);
      const { error } = await getAdmin()
        .from("scraper_settings")
        .upsert({ key: "traffic", value: { days }, updated_at: new Date().toISOString() }, { onConflict: "key" });
      if (error) throw error;
    } catch (e) {
      // Not written: counted again with the next batch.
      pending = merge([pending], batch)[0];
      console.error(`traffic: ${(e as { code?: string }).code ?? (e as Error).message}`);
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/** Every day measured, the current one included. */
export async function trafficDays(): Promise<TrafficDay[]> {
  // Visits before the launch are the team's own: the counters open at zero that day.
  const launch = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
    new Date(Date.parse(process.env.LAUNCH_AT ?? "2026-12-01T00:00:00+01:00")),
  );
  return merge(await stored(), pending).filter((d) => d.day >= launch);
}
