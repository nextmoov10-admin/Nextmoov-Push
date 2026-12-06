import { getAdmin } from "@/lib/server/admin";
import { requireAdmin } from "@/lib/server/content";
import { AI_DAILY_MAX, engineBeat, engineControl, engineJournal, setEngineControl } from "@/lib/server/engine";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const refuse = (message: string, status = 400) => reply({ error: "invalid", message }, status);
const STATUSES = ["queued", "ok", "empty", "blocked", "error", "listed"] as const;

/** Where the search engine stands: what it was asked, when it last spoke, what it did. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    const admin = getAdmin();
    const count = (status: string) =>
      admin.from("scraped_clubs").select("*", { count: "exact", head: true }).eq("status", status);
    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const found = (since: string) =>
      admin.from("contact_findings").select("*", { count: "exact", head: true }).gte("first_seen", since);
    const [control, beat, journal, sites, day, week, visitedDay] = await Promise.all([
      engineControl(),
      engineBeat(),
      engineJournal(),
      Promise.all(STATUSES.map(count)),
      found(dayAgo),
      found(weekAgo),
      admin.from("scraped_clubs").select("*", { count: "exact", head: true }).gte("last_crawl", dayAgo),
    ]);
    return reply({
      control,
      beat,
      journal: journal.slice(0, 80),
      sites: Object.fromEntries(STATUSES.map((s, i) => [s, sites[i].count ?? 0])),
      found: { day: day.count ?? 0, week: week.count ?? 0 },
      visitedDay: visitedDay.count ?? 0,
    });
  } catch (e) {
    console.error(`admin engine: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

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
    const action = body.action;
    if (action === "pause" || action === "resume")
      return reply({ control: await setEngineControl({ paused: action === "pause" }) });
    if (action === "pace") {
      const seconds = body.seconds;
      if (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 5 || seconds > 300)
        return refuse("Rythme : entre 5 et 300 secondes entre deux sites.");
      return reply({ control: await setEngineControl({ pauseSeconds: seconds }) });
    }
    if (action === "budget") {
      const dollars = body.dollars;
      if (typeof dollars !== "number" || !Number.isFinite(dollars) || dollars < 0 || dollars > AI_DAILY_MAX)
        return refuse(`Budget : entre 0 et ${AI_DAILY_MAX} $ par jour.`);
      return reply({ control: await setEngineControl({ aiDailyUsd: Math.round(dollars * 100) / 100 }) });
    }
    if (action === "discover") return reply({ control: await setEngineControl({ discoverNow: true }) });
    if (action === "visit" || action === "unvisit") {
      const key = typeof body.club === "string" ? body.club : "";
      const { data, error } = await getAdmin()
        .from("scraped_clubs")
        .select("club_key, status")
        .eq("club_key", key)
        .maybeSingle();
      if (error) throw error;
      if (!data) return refuse("Site inconnu.", 404);
      if (data.status === "listed") return refuse("Ce club n’a pas de site à visiter.");
      const { priority } = await engineControl();
      const rest = priority.filter((k) => k !== key);
      return reply({ control: await setEngineControl({ priority: action === "visit" ? [...rest, key].slice(-50) : rest }) });
    }
    if (action === "scraping" || action === "readingAi") {
      const value = body.value === true;
      return reply({ control: await setEngineControl({ [action]: value }) });
    }
    if (action === "countries" || action === "positions" || action === "ageCategories") {
      const value = Array.isArray(body.value) ? body.value.filter((v) => typeof v === "string") : [];
      return reply({ control: await setEngineControl({ [action]: value }) });
    }
    return refuse("Action inconnue.");
  } catch (e) {
    console.error(`admin engine: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
