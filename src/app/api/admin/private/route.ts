import { builtInCatalogue } from "@/lib/content";
import { contactSecret } from "@/lib/server/contact-secrets";
import { contentPrivate, contentRows, requireAdmin } from "@/lib/server/content";
import { guideParagraphs } from "@/lib/server/guides";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** What an admin needs to edit one item: contact coordinates or guide text. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  const query = new URL(request.url).searchParams;
  const kind = query.get("kind");
  const id = query.get("id") ?? "";
  if (kind !== "contact" && kind !== "guide") return reply({ error: "bad_request" }, 400);
  try {
    const known =
      builtInCatalogue()[kind === "contact" ? "contacts" : "guides"].some((i) => i.id === id) ||
      (await contentRows()).some((r) => r.kind === kind && r.id === id);
    if (!known) return reply({ error: "not_found" }, 404);
    const managed = await contentPrivate(kind, id);
    if (kind === "guide")
      return reply({
        paragraphs: Array.isArray(managed?.paragraphs)
          ? managed.paragraphs
          : (guideParagraphs(id) ?? []),
      });
    const imported = managed ? null : contactSecret(id);
    const from = (managed ?? imported ?? {}) as Record<string, unknown>;
    return reply({
      name: String(from.name ?? ""),
      email: String(from.email ?? ""),
      phone: String(from.phone ?? ""),
      source: String(from.source ?? ""),
    });
  } catch (e) {
    console.error(`admin private: ${(e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
