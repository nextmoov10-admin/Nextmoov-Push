import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";
import { memberAccess } from "@/lib/server/billing";
import { serverCatalogue } from "@/lib/server/content";
import { opportunityTiming } from "@/lib/opportunity-time";

const badRequest = () =>
  Response.json({ error: "bad_request" }, { status: 400 });
const unavailable = () =>
  Response.json({ error: "service_unavailable" }, { status: 503 });

/** Spends Moovs on a contact or an application. The price comes from the catalogue. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest();
  }
  const { type, id, channel } = (body && typeof body === "object" ? body : {}) as {
    type?: unknown;
    id?: unknown;
    channel?: unknown;
  };
  if (typeof id !== "string") return badRequest();
  if (channel !== undefined && channel !== "email" && channel !== "phone") return badRequest();
  // The member area is for subscribers: no unlock and no application without a subscription.
  try {
    if (!(await memberAccess(user)))
      return Response.json({ error: "subscription_required" }, { status: 403 });
  } catch {
    return unavailable();
  }
  let cost: number;
  let label: string;
  let closesAt = "";
  const catalogue = await serverCatalogue();
  if (type === "contact") {
    const item = catalogue.contacts.find((c) => c.id === id);
    if (!item) return badRequest();
    cost = item.cost;
    const channelLabel = channel ? ` · ${channel === "email" ? "E-mail" : "Téléphone"}` : "";
    label = `Contact · ${item.role}${channelLabel}`;
  } else if (type === "application") {
    const item = catalogue.opportunities.find((o) => o.id === id);
    if (!item) return badRequest();
    closesAt = item.closesAt;
    cost = item.cost;
    label = `Candidature · ${item.club}`;
  } else {
    return badRequest();
  }
  const admin = getAdmin();
  const balance = async () => {
    const { data, error } = await admin.rpc("moves_balance", {
      p_user: user.id,
    });
    if (error) throw error;
    return (data ?? 0) as number;
  };
  try {
    if (type === "application") {
      if (opportunityTiming(closesAt, Date.now()).closed) {
        // An application already made stays a duplicate after the deadline.
        const { data: owned, error: ownedError } = await admin
          .from("purchases")
          .select("id")
          .eq("user_id", user.id)
          .eq("item_type", "application")
          .eq("item_id", id)
          .maybeSingle();
        if (ownedError) throw ownedError;
        return Response.json({
          result: owned ? "duplicate" : "closed",
          balance: await balance(),
        });
      }
    }
    const { data, error } = await admin.rpc("spend_moves", {
      p_user: user.id,
      p_type: type,
      p_id: id,
      p_moves: cost,
      p_label: label,
      p_channel: channel ?? null,
    });
    if (error) throw error;
    return Response.json({ result: data, balance: await balance() });
  } catch (e) {
    console.error(`spend: ${(e as { code?: string }).code ?? "error"}`);
    return unavailable();
  }
}
