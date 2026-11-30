import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";
import { readSubscription } from "@/lib/server/billing";
import { isAdmin } from "@/lib/server/content";

/** The player's account state: balance, offer, recent movements, purchases. */
export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const admin = getAdmin();
  const [balance, ledger, purchases, subscription] = await Promise.all([
    admin.rpc("moves_balance", { p_user: user.id }),
    admin
      .from("moves_ledger")
      .select("amount, kind, label, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    admin.from("purchases").select("item_type, item_id").eq("user_id", user.id),
    readSubscription(user.id),
  ]);
  const failed = [balance, ledger, purchases, subscription].find((r) => r.error);
  if (failed?.error) {
    console.error(`account: ${failed.error.code}`);
    return Response.json({ error: "service_unavailable" }, { status: 503 });
  }
  const sub = subscription.data;
  return Response.json({
    balance: balance.data ?? 0,
    plan: sub?.plan ?? null,
    status: sub?.status ?? null,
    currentPeriodEnd: sub?.current_period_end ?? null,
    cancelAtPeriodEnd: sub?.cancel_at_period_end ?? false,
    ledger: ledger.data,
    purchases: purchases.data,
    // Shows the door to /admin; every admin route checks again.
    admin: isAdmin(user),
  });
}
