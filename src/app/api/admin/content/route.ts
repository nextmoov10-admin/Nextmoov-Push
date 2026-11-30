import { randomBytes } from "node:crypto";
import { builtInCatalogue, contentKinds, type ContentKind } from "@/lib/content";
import { checkContent, newContentId } from "@/lib/content-validate";
import { getAdmin } from "@/lib/server/admin";
import { contactSecret } from "@/lib/server/contact-secrets";
import { contentRows, forgetContent, requireAdmin } from "@/lib/server/content";
import { guideParagraphs } from "@/lib/server/guides";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const refuse = (message: string, status = 400) => reply({ error: "invalid", message }, status);
const lists = {
  opportunity: "opportunities",
  club: "clubs",
  contact: "contacts",
  guide: "guides",
} as const;
const builtIn = (kind: ContentKind, id: string) =>
  (builtInCatalogue()[lists[kind]] as { id: string }[]).find((item) => item.id === id);
const nameField = { opportunity: "title", club: "name", contact: "role", guide: "title" } as const;

/** Every stored row, for the admin screen. Private parts are read one by one. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    return reply({ rows: await contentRows(true) });
  } catch {
    return reply({ error: "service_unavailable" }, 503);
  }
}

/** Saves, hides, shows or deletes one item. */
export async function POST(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return refuse("Demande illisible.");
  }
  const { action, kind, data, secret } = body ?? {};
  if (typeof kind !== "string" || !contentKinds.includes(kind as ContentKind))
    return refuse("Type de contenu inconnu.");
  const k = kind as ContentKind;
  const table = getAdmin().from("content_items");
  const stamp = { updated_at: new Date().toISOString(), updated_by: user.id };
  try {
    const rows = await contentRows(true);
    const stored = (id: string) => rows.find((r) => r.kind === k && r.id === id);
    let id = body.id;
    if (id !== undefined && (typeof id !== "string" || (!stored(id) && !builtIn(k, id))))
      return refuse("Cet élément n’existe plus. Recharge la page.", 404);

    if (action === "save") {
      const fresh = id === undefined;
      if (fresh) {
        const name = (data as Record<string, unknown> | null)?.[nameField[k]];
        id = newContentId(k, typeof name === "string" ? name : "", randomBytes(3).toString("hex"));
      }
      const itemId = id as string;
      // Coordinates or text already there stay when the form sends none.
      const keeps =
        !fresh &&
        (k === "contact"
          ? Boolean(contactSecret(itemId)) || (await hasPrivate(k, itemId))
          : k === "guide"
            ? Boolean(guideParagraphs(itemId)) || (await hasPrivate(k, itemId))
            : true);
      const checked = checkContent(k, itemId, data, secret, keeps);
      if (!checked.ok) return refuse(checked.error);
      if (k === "contact") {
        const clubId = checked.data.clubId as string;
        if (!builtIn("club", clubId) && !rows.some((r) => r.kind === "club" && r.id === clubId))
          return refuse("Club : ce club n’existe pas.");
      }
      const { error } = await table.upsert({
        kind: k,
        id: itemId,
        data: checked.data,
        ...(checked.private ? { private: checked.private } : {}),
        ...stamp,
      });
      if (error) throw error;
    } else if (action === "hide" || action === "show") {
      if (typeof id !== "string") return refuse("Élément manquant.");
      const row = stored(id);
      const { error } = await table.upsert({
        kind: k,
        id,
        data: row?.data ?? builtIn(k, id),
        hidden: action === "hide",
        ...stamp,
      });
      if (error) throw error;
    } else if (action === "delete") {
      if (typeof id !== "string") return refuse("Élément manquant.");
      const { error } = await table.delete().eq("kind", k).eq("id", id);
      if (error) throw error;
      // The contacts added to a club that no longer exists go with it.
      if (k === "club" && !builtIn(k, id)) {
        const gone = await table.delete().eq("kind", "contact").eq("data->>clubId", id);
        if (gone.error) throw gone.error;
      }
    } else {
      return refuse("Action inconnue.");
    }
    forgetContent();
    return reply({ id, rows: await contentRows(true) });
  } catch (e) {
    console.error(`admin content: ${(e as { code?: string }).code ?? (e as Error).message}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

async function hasPrivate(kind: ContentKind, id: string) {
  const { data, error } = await getAdmin()
    .from("content_items")
    .select("id")
    .eq("kind", kind)
    .eq("id", id)
    .not("private", "is", null)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
