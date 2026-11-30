import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
type Params = { params: Promise<{ id: string }> };

/** Where the player's report on this contact stands, null without one. */
export async function GET(request: Request, { params }: Params) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await params;
  const { data, error } = await getAdmin()
    .from("contact_reports")
    .select("status")
    .eq("user_id", user.id)
    .eq("contact_id", id)
    .maybeSingle();
  if (error) return reply({ error: "service_unavailable" }, 503);
  return reply({ status: data?.status ?? null });
}

/** « This contact no longer answers »: only for a contact the player unlocked, once. */
export async function POST(request: Request, { params }: Params) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { note?: unknown } | null;
  const note = typeof body?.note === "string" ? body.note.replace(/\s+/g, " ").trim().slice(0, 400) : "";
  const admin = getAdmin();
  try {
    const { data: owned, error: ownedError } = await admin
      .from("purchases")
      .select("id")
      .eq("user_id", user.id)
      .eq("item_type", "contact")
      .eq("item_id", id)
      .maybeSingle();
    if (ownedError) throw ownedError;
    if (!owned) return reply({ error: "forbidden" }, 403);
    const { error } = await admin
      .from("contact_reports")
      .upsert({ user_id: user.id, contact_id: id, note }, { onConflict: "user_id,contact_id", ignoreDuplicates: true });
    if (error) throw error;
    const { data } = await admin
      .from("contact_reports")
      .select("status")
      .eq("user_id", user.id)
      .eq("contact_id", id)
      .single();
    return reply({ status: data?.status ?? "pending" });
  } catch (e) {
    console.error(`report: ${(e as { code?: string }).code ?? "error"}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
