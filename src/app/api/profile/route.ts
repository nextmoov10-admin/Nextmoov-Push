import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// Every text field of the profile, with the longest text each may hold. The photo and the Vestiaire are read apart.
const FIELDS: Record<string, number> = {
  firstName: 40, lastName: 60, age: 3, position: 40, secondary: 40, region: 60, city: 60, club: 80,
  level: 40, foot: 20, height: 4, bio: 600, goal: 120, matches: 4, goals: 4, assists: 4, video: 300,
};
const ANSWERS = ["position", "level", "goal"];
const CARD_STYLES = ["volt", "carbon", "ice"];
/** The portrait a player chose, as the app shrinks it: a JPEG of 640 px at most. */
const isPhoto = (v: unknown): v is string => typeof v === "string" && v.length <= 420_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
type Career = { xp: number; guidesRead: string[]; cardStyle: string };
/** What the player did in the Vestiaire, read from anything a browser may send. */
function career(v: unknown): Career | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const xp = Number(c.xp);
  const read = Array.isArray(c.guidesRead) ? c.guidesRead.filter((g): g is string => typeof g === "string" && /^[\w-]{1,64}$/.test(g)) : [];
  return {
    xp: Number.isInteger(xp) && xp >= 0 && xp <= 100_000 ? xp : 0,
    guidesRead: [...new Set(read)].slice(0, 300),
    cardStyle: CARD_STYLES.includes(c.cardStyle as string) ? (c.cardStyle as string) : "volt",
  };
}
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The player's own profile, or null when nothing was saved yet. */
export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { data, error } = await getAdmin()
    .from("player_profiles")
    .select("profile, answers")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    console.error(`profile: ${error.code}`);
    return reply({ error: "service_unavailable" }, 503);
  }
  return reply({ profile: data?.profile ?? null, answers: data?.answers ?? {} });
}

/** Saves the profile, and the answers of the public path when they are given. */
export async function PUT(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const body = (await request.json().catch(() => null)) as { profile?: Record<string, unknown>; answers?: Record<string, unknown>; career?: unknown } | null;
  if (!body?.profile || typeof body.profile !== "object") return reply({ error: "invalid" }, 400);
  const profile: Record<string, unknown> = {};
  for (const [field, max] of Object.entries(FIELDS)) profile[field] = text(body.profile[field], max);
  // The portrait and the Vestiaire follow the player from one device to the other. What this
  // request does not carry is kept as it was: the portrait is only sent when it changes.
  const { data: before, error: readError } = await getAdmin().from("player_profiles").select("profile").eq("user_id", user.id).maybeSingle();
  if (readError) {
    console.error(`profile read: ${readError.code}`);
    return reply({ error: "service_unavailable" }, 503);
  }
  const kept = (before?.profile ?? {}) as { photo?: string; career?: Career };
  const sent = body.profile.photo;
  if (isPhoto(sent)) profile.photo = sent;
  else if (sent !== "" && kept.photo) profile.photo = kept.photo;
  const now = career(body.career);
  if (now || kept.career) {
    const was = kept.career;
    profile.career = now
      ? {
          // Reading a guide on one device never erases what was read on the other.
          xp: Math.max(now.xp, was?.xp ?? 0),
          guidesRead: [...new Set([...(was?.guidesRead ?? []), ...now.guidesRead])].slice(0, 300),
          cardStyle: now.cardStyle,
        }
      : was;
  }
  const age = Number(profile.age);
  const row: Record<string, unknown> = {
    user_id: user.id,
    profile,
    position: profile.position as string,
    level: profile.level as string,
    region: profile.region as string,
    city: profile.city as string,
    age: Number.isInteger(age) && age >= 5 && age <= 60 ? age : null,
    goal: profile.goal as string,
    updated_at: new Date().toISOString(),
  };
  if (body.answers && typeof body.answers === "object") {
    const answers: Record<string, string> = {};
    for (const key of ANSWERS) answers[key] = text(body.answers[key], 60);
    if (Object.values(answers).some(Boolean)) row.answers = answers;
  }
  const { error } = await getAdmin().from("player_profiles").upsert(row);
  if (error) {
    console.error(`profile save: ${error.code}`);
    return reply({ error: "service_unavailable" }, 503);
  }
  return reply({ ok: true });
}
