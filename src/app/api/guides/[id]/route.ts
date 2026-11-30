import { requireUser } from "@/lib/server/auth";
import { readSubscription } from "@/lib/server/billing";
import { contentPrivate, serverCatalogue } from "@/lib/server/content";
import { guideParagraphs } from "@/lib/server/guides";
import { hasLockerAccess, type PlanId } from "@/lib/plans";

/** Guide text, reserved to players with an active Medium or Premium offer. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!(await serverCatalogue()).guides.some((g) => g.id === id))
    return Response.json({ error: "not_found" }, { status: 404 });
  const { data, error } = await readSubscription(user.id);
  if (error) {
    console.error(`guides: ${error.code}`);
    return Response.json({ error: "service_unavailable" }, { status: 503 });
  }
  if (
    !hasLockerAccess(
      (data?.plan as PlanId | undefined) ?? null,
      data?.status ?? null,
    )
  )
    return Response.json({ error: "forbidden" }, { status: 403 });
  // The text written in /admin comes first, then the built-in one.
  let managed: Record<string, unknown> | null;
  try {
    managed = await contentPrivate("guide", id);
  } catch (e) {
    console.error((e as Error).message);
    return Response.json({ error: "service_unavailable" }, { status: 503 });
  }
  const paragraphs = Array.isArray(managed?.paragraphs)
    ? (managed.paragraphs as string[])
    : guideParagraphs(id);
  if (!paragraphs) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ paragraphs });
}
