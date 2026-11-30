// Run: node --import tsx scripts/purge.mts            (lists what would go, deletes nothing)
//      node --import tsx scripts/purge.mts --apply    (deletes)
// Keeps the promises of the privacy policy:
//  - an order started without payment is erased after 30 days, with the account it opened;
//  - an account nobody signed in to for 3 years is erased, unless a subscription is running.
// Payments stay at Stripe for the accounting period; nothing is deleted there.
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const apply = process.argv.includes("--apply");
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const DAY = 86_400_000;
const before = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

async function everyUser() {
  const users = [];
  for (let page = 1; ; page++) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}
async function ids(table: string, column = "user_id") {
  const out = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await service.from(table).select(column).order(column).range(from, from + 999);
    if (error) throw error;
    for (const row of data as unknown as Record<string, string>[]) out.add(row[column]);
    if (data.length < 1000) return out;
  }
}

const users = await everyUser();
const [subscribed, bought, credited, orders] = await Promise.all([
  ids("subscriptions"),
  ids("purchases"),
  ids("moves_ledger"),
  service.from("path_orders").select("user_id, created_at").lt("created_at", before(30)),
]);
if (orders.error) throw orders.error;
const stale = new Set((orders.data ?? []).map((o) => o.user_id));

const unpaid = users.filter(
  (u) =>
    stale.has(u.id) &&
    !u.last_sign_in_at &&
    !subscribed.has(u.id) &&
    !bought.has(u.id) &&
    !credited.has(u.id) &&
    !admins.includes((u.email ?? "").toLowerCase()),
);
const { data: running, error: runningError } = await service
  .from("subscriptions")
  .select("user_id")
  .in("status", ["active", "trialing", "past_due"]);
if (runningError) throw runningError;
const active = new Set((running ?? []).map((r) => r.user_id));
const idle = users.filter(
  (u) =>
    (u.last_sign_in_at ?? u.created_at) < before(3 * 365) &&
    !active.has(u.id) &&
    !admins.includes((u.email ?? "").toLowerCase()) &&
    !unpaid.includes(u),
);

console.log(`${new Date().toISOString()} comptes: ${users.length} · commandes non payées de plus de 30 jours: ${unpaid.length} · comptes inactifs depuis 3 ans: ${idle.length} · ${apply ? "suppression" : "simulation"}`);
if (apply)
  for (const user of [...unpaid, ...idle]) {
    // The rows of the account go with it (on delete cascade).
    const { error } = await service.auth.admin.deleteUser(user.id);
    console.log(error ? `échec ${user.id}: ${error.message}` : `supprimé ${user.id}`);
  }
