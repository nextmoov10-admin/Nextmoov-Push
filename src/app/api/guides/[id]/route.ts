import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";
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
  const paragraphs = guideParagraphs(id);
  if (!paragraphs)
    return Response.json({ error: "not_found" }, { status: 404 });
  const { data, error } = await getAdmin()
    .from("subscriptions")
    .select("plan, status")
    .eq("user_id", user.id)
    .maybeSingle();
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
  return Response.json({ paragraphs });
}
