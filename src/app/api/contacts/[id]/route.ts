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
    .select("id")
    .eq("user_id", user.id)
    .eq("item_type", "contact")
    .eq("item_id", id)
    .maybeSingle();
  if (error) {
    console.error(`contacts: ${error.code}`);
    return reply({ error: "service_unavailable" }, 503);
  }
  if (!data) return reply({ error: "forbidden" }, 403);
  // Coordinates typed in /admin come first, then the ones of the import.
  let managed: Record<string, unknown> | null;
  try {
    managed = await contentPrivate("contact", id);
  } catch (e) {
    console.error((e as Error).message);
    return reply({ error: "service_unavailable" }, 503);
  }
  if (managed)
    return reply({
      name: String(managed.name ?? ""),
      email: String(managed.email ?? ""),
      phone: String(managed.phone ?? ""),
      source: String(managed.source ?? ""),
      toVerify: false,
    });
  const secret = contactSecret(id);
  if (!secret) return reply({ error: "service_unavailable" }, 503);
  return reply({
    name: secret.name,
    email: secret.email,
    phone: secret.phone,
    source: secret.source,
    toVerify: secret.reliability === "basse",
  });
}
