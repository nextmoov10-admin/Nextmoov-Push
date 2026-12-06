import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";
import { contactSecret } from "@/lib/server/contact-secrets";
import { contentPrivate, serverCatalogue } from "@/lib/server/content";

const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });

/** Coordinates of a contact, only for the player who unlocked it. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!(await serverCatalogue()).contacts.some((c) => c.id === id))
    return reply({ error: "not_found" }, 404);
  const { data, error } = await getAdmin()
    .from("purchases")
    .select("id, channel")
    .eq("user_id", user.id)
    .eq("item_type", "contact")
    .eq("item_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error(`contacts: ${error.code}`);
    return reply({ error: "service_unavailable" }, 503);
  }
  if (!data) return reply({ error: "forbidden" }, 403);
  // If unlocked by channel, only that channel is revealed
  const unlockedChannels = new Set<string>();
  if (data.channel === null) {
    // Full unlock: both email and phone are revealed
    unlockedChannels.add("email");
    unlockedChannels.add("phone");
  } else if (data.channel) {
    unlockedChannels.add(data.channel);
  }
  // Coordinates typed in /admin come first, then the ones of the import.
  let managed: Record<string, unknown> | null;
  try {
    managed = await contentPrivate("contact", id);
  } catch (e) {
    console.error((e as Error).message);
    return reply({ error: "service_unavailable" }, 503);
  }
  if (managed) {
    return reply({
      name: String(managed.name ?? ""),
      email: unlockedChannels.has("email") ? String(managed.email ?? "") : "",
      phone: unlockedChannels.has("phone") ? String(managed.phone ?? "") : "",
      source: String(managed.source ?? ""),
      toVerify: false,
    });
  }
  const secret = contactSecret(id);
  if (!secret) return reply({ error: "service_unavailable" }, 503);
  return reply({
    name: String(secret.name ?? ""),
    email: unlockedChannels.has("email") ? String(secret.email ?? "") : "",
    phone: unlockedChannels.has("phone") ? String(secret.phone ?? "") : "",
    source: String(secret.source ?? ""),
    toVerify: secret.reliability === "basse",
  });
}
