import "server-only";
import type Stripe from "stripe";
import { isActiveStatus, plans, type PlanId } from "@/lib/plans";
import { everyRow, getAdmin } from "./admin";
import { isAdmin, isOwner, serverCatalogue } from "./content";
import type { User } from "@supabase/supabase-js";
import { getStripe, stripeTestMode } from "./stripe";

/** How far back the daily series go. */
const DAYS = 730;
const DAY = 86_400_000;
const TTL_MS = 5 * 60_000;

/** One calendar day, Paris time: what happened in the app and at Stripe. */
export type DayStats = {
  day: string;
  signups: number;
  movesBought: number;
  movesAllowed: number;
  movesGiven: number;
  movesSpent: number;
  movesRefunded: number;
  unlocks: number;
  applications: number;
  /** Players who spent at least one Move that day. */
  spenders: number;
  revenueCents: number;
  subscriptionCents: number;
  packCents: number;
  refundCents: number;
  payments: number;
  newSubscriptions: number;
  endedSubscriptions: number;
};

export type PlayerRow = {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  plan: PlanId | null;
  status: string | null;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  balance: number;
  spent: number;
  bought: number;
  unlocked: number;
  applications: number;
  hasProfile: boolean;
  /** "owner": listed on the server, gives the access. "admin": given the access by an owner. */
  role: "owner" | "admin" | null;
  /** Has opened the link of the confirmation e-mail. */
  confirmed: boolean;
};

export type AdminStats = {
  generatedAt: string;
  /** "test" while the Stripe key is a test key: every amount is fictional. */
  stripeMode: "test" | "live";
  /** The figures count from this day on, the team's accounts left out. */
  launch: string;
  /** False when Stripe did not answer: money figures are missing, the rest is right. */
  stripeOk: boolean;
  days: DayStats[];
  now: {
    accounts: number;
    active7: number;
    active30: number;
    profiles: number;
    subscribers: number;
    byPlan: Record<PlanId, number>;
    endingSoon: number;
    pastDue: number;
    mrrCents: number;
    movesOutstanding: number;
    movesOutstandingPlayers: number;
    pendingOrders: number;
    reportsPending: number;
    removalsPending: number;
    clubs: number;
    contacts: number;
    opportunities: number;
    findingsPending: number;
  };
  /** Since the beginning. */
  ever: {
    revenueCents: number;
    refundCents: number;
    payingPlayers: number;
    movesSpent: number;
    movesCredited: number;
    spenders: number;
    unlocks: number;
    applications: number;
    reports: number;
    refundedReports: number;
  };
  /** Moves spent and by how many different players, over the last 7, 30, 90, 365 and 730 days. */
  windows: Record<string, { spent: number; spenders: number; signups: number }>;
  top: {
    contacts: { id: string; label: string; club: string; n: number }[];
    clubs: { id: string; label: string; n: number }[];
    opportunities: { id: string; label: string; n: number }[];
  };
};

const parisDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
const dayOf = (at: string | number | Date) => parisDay.format(new Date(at));

type AuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  app_metadata?: Record<string, unknown>;
  created_at: string;
  last_sign_in_at?: string | null;
};

/** Every account. The auth API pages by 1000 at most. */
async function allUsers(): Promise<AuthUser[]> {
  const users: AuthUser[] = [];
  for (let page = 1; page <= 200; page++) {
    const { data, error } = await getAdmin().auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...(data.users as AuthUser[]));
    if (data.users.length < 1000) break;
  }
  return users;
}

type Money = {
  ok: boolean;
  charges: { created: number; amount: number; refunded: number; subscription: boolean; customer: string | null }[];
  subscriptions: { created: number; ended: number | null }[];
};

/** Paid charges and subscriptions of the period, straight from Stripe: the app keeps no amount. */
async function money(since: number): Promise<Money> {
  try {
    const stripe = getStripe();
    // The two lists are read side by side: each is paged by a hundred.
    const [charges, subscriptions] = await Promise.all([
      (async () => {
        const list: Money["charges"] = [];
        for await (const c of stripe.charges.list({ created: { gte: Math.floor(since / 1000) }, limit: 100 })) {
          if (!c.paid || c.status !== "succeeded") continue;
          list.push({
            created: c.created * 1000,
            amount: c.amount,
            refunded: c.amount_refunded,
            // Stripe describes the charge of an invoice itself ("Subscription creation", "Subscription update").
            subscription: /^subscription/i.test(c.description ?? ""),
            customer: typeof c.customer === "string" ? c.customer : (c.customer?.id ?? null),
          });
          if (list.length >= 20_000) break;
        }
        return list;
      })(),
      (async () => {
        const list: Money["subscriptions"] = [];
        for await (const s of stripe.subscriptions.list({ status: "all", limit: 100 }) as AsyncIterable<Stripe.Subscription>) {
          list.push({ created: s.created * 1000, ended: s.ended_at ? s.ended_at * 1000 : null });
          if (list.length >= 20_000) break;
        }
        return list;
      })(),
    ]);
    return { ok: true, charges, subscriptions };
  } catch (e) {
    console.error(`stats: stripe ${(e as Error).message.slice(0, 80)}`);
    return { ok: false, charges: [], subscriptions: [] };
  }
}

type Ledger = { user_id: string; amount: number; kind: string; created_at: string };
type Purchase = { user_id: string; item_type: string; item_id: string; created_at: string };
type Subscription = {
  user_id: string;
  plan: PlanId;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};

async function gather() {
  const admin = getAdmin();
  const head = (table: string, filter?: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => {
    const q = base(table);
    return (filter ? filter(q) : q).then((r) => (r.error ? 0 : (r.count ?? 0)));
  };
  const base = (table: string) => admin.from(table).select("*", { count: "exact", head: true });
  const since = Date.now() - DAYS * DAY;
  const [users, ledger, purchases, subs, profiles, catalogue, stripeData, pendingOrders, reports, refundedReports, reportsPending, removalsPending, findingsPending] =
    await Promise.all([
      allUsers(),
      everyRow<Ledger>((from, to) =>
        admin.from("moves_ledger").select("user_id, amount, kind, created_at").order("created_at").order("id").range(from, to),
      ),
      everyRow<Purchase>((from, to) =>
        admin.from("purchases").select("user_id, item_type, item_id, created_at").order("created_at").order("id").range(from, to),
      ),
      everyRow<Subscription>((from, to) =>
        admin
          .from("subscriptions")
          .select("user_id, plan, status, current_period_end, cancel_at_period_end")
          .order("user_id")
          .range(from, to),
      ),
      everyRow<{ user_id: string }>((from, to) =>
        admin.from("player_profiles").select("user_id").order("user_id").range(from, to),
      ).catch(() => []),
      serverCatalogue(),
      // Test payments are not money: the dashboard starts at zero and only counts real ones.
      stripeTestMode() ? Promise.resolve({ ok: true, charges: [], subscriptions: [] }) : money(since),
      head("path_orders"),
      head("contact_reports"),
      head("contact_reports", (q) => q.eq("status", "refunded")),
      head("contact_reports", (q) => q.eq("status", "pending")),
      head("removal_requests", (q) => q.eq("status", "pending")),
      head("contact_findings", (q) => q.eq("status", "pending")),
    ]);
  return { users, ledger, purchases, subs, profiles, catalogue, stripeData, pendingOrders, reports, refundedReports, reportsPending, removalsPending, findingsPending };
}

type Gathered = Awaited<ReturnType<typeof gather>>;
let cached: { at: number; data: Gathered } | undefined;
let running: Promise<Gathered> | undefined;

/** One read of everything, shared by the dashboard and the list of players for five minutes. */
async function gathered(fresh = false): Promise<Gathered> {
  if (!fresh && cached && Date.now() - cached.at < TTL_MS) return cached.data;
  running ??= gather()
    .then((data) => {
      cached = { at: Date.now(), data };
      return data;
    })
    .finally(() => {
      running = undefined;
    });
  return running;
}

/** After a change made from /admin, the next read starts again from the base. */
export function forgetStats() {
  cached = undefined;
}

/** The day the site opens to players: nothing before it is counted. `LAUNCH_AT` in the environment moves it. */
export const launchTime = () => Date.parse(process.env.LAUNCH_AT ?? "2026-12-01T00:00:00+01:00");

export async function adminStats(fresh = false): Promise<AdminStats> {
  const raw = await gathered(fresh);
  // While Stripe is in test mode, every subscription, Move and unlock comes from a trial
  // payment of the team: none of it is counted. The figures start with the first real payment.
  const trial = stripeTestMode() ? { ...raw, ledger: [], purchases: [], subs: [], pendingOrders: 0 } : raw;
  // The figures are those of the players since the launch: the team's own accounts and whatever
  // was created while the site was being built are left out, so that the counters open at zero.
  const launch = launchTime();
  const users = trial.users.filter((u) => !isAdmin(u as User) && new Date(u.created_at).getTime() >= launch);
  const mine = new Set(users.map((u) => u.id));
  const g = {
    ...trial,
    users,
    ledger: trial.ledger.filter((l) => mine.has(l.user_id)),
    purchases: trial.purchases.filter((p) => mine.has(p.user_id)),
    subs: trial.subs.filter((sub) => mine.has(sub.user_id)),
    profiles: trial.profiles.filter((p) => mine.has(p.user_id)),
    stripeData: { ...trial.stripeData, charges: trial.stripeData.charges.filter((c) => c.created * 1000 >= launch) },
  };
  const now = Date.now();
  const first = now - (DAYS - 1) * DAY;
  const days = new Map<string, DayStats>();
  for (let i = 0; i < DAYS; i++) {
    const day = dayOf(first + i * DAY);
    days.set(day, {
      day,
      signups: 0,
      movesBought: 0,
      movesAllowed: 0,
      movesGiven: 0,
      movesSpent: 0,
      movesRefunded: 0,
      unlocks: 0,
      applications: 0,
      spenders: 0,
      revenueCents: 0,
      subscriptionCents: 0,
      packCents: 0,
      refundCents: 0,
      payments: 0,
      newSubscriptions: 0,
      endedSubscriptions: 0,
    });
  }
  const at = (when: string | number) => days.get(dayOf(when));

  for (const u of g.users) {
    const d = at(u.created_at);
    if (d) d.signups++;
  }

  const balance = new Map<string, number>();
  const spentBy = new Map<string, number>();
  const boughtBy = new Map<string, number>();
  const spendersOf = new Map<string, Set<string>>();
  let movesSpent = 0;
  let movesCredited = 0;
  for (const l of g.ledger) {
    balance.set(l.user_id, (balance.get(l.user_id) ?? 0) + l.amount);
    const d = at(l.created_at);
    if (l.kind === "contact" || l.kind === "application") {
      movesSpent -= l.amount;
      spentBy.set(l.user_id, (spentBy.get(l.user_id) ?? 0) - l.amount);
      if (d) {
        d.movesSpent -= l.amount;
        const who = spendersOf.get(d.day) ?? new Set<string>();
        who.add(l.user_id);
        spendersOf.set(d.day, who);
      }
    } else if (l.kind === "refund") {
      // A refund undoes a spend: the Moves are back, they were not consumed.
      movesSpent -= l.amount;
      spentBy.set(l.user_id, (spentBy.get(l.user_id) ?? 0) - l.amount);
      if (d) d.movesRefunded += l.amount;
    } else {
      movesCredited += l.amount;
      if (l.kind === "pack") boughtBy.set(l.user_id, (boughtBy.get(l.user_id) ?? 0) + l.amount);
      if (d) {
        if (l.kind === "pack") d.movesBought += l.amount;
        else if (l.kind === "plan_allowance") d.movesAllowed += l.amount;
        else d.movesGiven += l.amount;
      }
    }
  }
  for (const [day, who] of spendersOf) days.get(day)!.spenders = who.size;

  const unlockedBy = new Map<string, number>();
  const appliedBy = new Map<string, number>();
  const tally = { contact: new Map<string, number>(), application: new Map<string, number>() };
  for (const p of g.purchases) {
    const kind = p.item_type === "application" ? "application" : "contact";
    tally[kind].set(p.item_id, (tally[kind].get(p.item_id) ?? 0) + 1);
    (kind === "contact" ? unlockedBy : appliedBy).set(p.user_id, ((kind === "contact" ? unlockedBy : appliedBy).get(p.user_id) ?? 0) + 1);
    const d = at(p.created_at);
    if (d) d[kind === "contact" ? "unlocks" : "applications"]++;
  }

  let revenue = 0;
  let refunds = 0;
  const payers = new Set<string>();
  for (const c of g.stripeData.charges) {
    revenue += c.amount;
    refunds += c.refunded;
    if (c.customer) payers.add(c.customer);
    const d = at(c.created);
    if (!d) continue;
    d.revenueCents += c.amount;
    d.refundCents += c.refunded;
    d.payments++;
    if (c.subscription) d.subscriptionCents += c.amount;
    else d.packCents += c.amount;
  }
  for (const s of g.stripeData.subscriptions) {
    const made = at(s.created);
    if (made) made.newSubscriptions++;
    const ended = s.ended ? at(s.ended) : undefined;
    if (ended) ended.endedSubscriptions++;
  }

  const live = g.subs.filter((s) => isActiveStatus(s.status));
  const byPlan = { starter: 0, medium: 0, premium: 0 } as Record<PlanId, number>;
  for (const s of live) byPlan[s.plan]++;
  const seen = (days: number) =>
    g.users.filter((u) => u.last_sign_in_at && now - new Date(u.last_sign_in_at).getTime() < days * DAY).length;
  const { clubs, contacts, opportunities } = g.catalogue;
  const top = (map: Map<string, number>) => [...map].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const clubTally = new Map<string, number>();
  for (const [id, n] of tally.contact) {
    const clubId = contacts.find((c) => c.id === id)?.clubId;
    if (clubId) clubTally.set(clubId, (clubTally.get(clubId) ?? 0) + n);
  }
  const positive = [...balance.values()].filter((b) => b > 0);

  return {
    generatedAt: new Date(cached?.at ?? now).toISOString(),
    stripeMode: stripeTestMode() ? "test" : "live",
    launch: new Date(launch).toISOString(),
    stripeOk: g.stripeData.ok,
    days: [...days.values()],
    now: {
      accounts: g.users.length,
      active7: seen(7),
      active30: seen(30),
      profiles: g.profiles.length,
      subscribers: live.length,
      byPlan,
      endingSoon: live.filter((s) => s.cancel_at_period_end).length,
      pastDue: live.filter((s) => s.status === "past_due").length,
      mrrCents: live.filter((s) => !s.cancel_at_period_end).reduce((sum, s) => sum + plans[s.plan].priceCents, 0),
      movesOutstanding: positive.reduce((a, b) => a + b, 0),
      movesOutstandingPlayers: positive.length,
      pendingOrders: g.pendingOrders,
      reportsPending: g.reportsPending,
      removalsPending: g.removalsPending,
      clubs: clubs.length,
      contacts: contacts.length,
      opportunities: opportunities.length,
      findingsPending: g.findingsPending,
    },
    ever: {
      revenueCents: revenue,
      refundCents: refunds,
      payingPlayers: payers.size,
      movesSpent,
      movesCredited,
      spenders: [...spentBy.values()].filter((n) => n > 0).length,
      unlocks: g.purchases.filter((p) => p.item_type === "contact").length,
      applications: g.purchases.filter((p) => p.item_type === "application").length,
      reports: g.reports,
      refundedReports: g.refundedReports,
    },
    windows: Object.fromEntries(
      [7, 30, 90, 365, 730].map((span) => {
        const since = now - span * DAY;
        const who = new Set<string>();
        let spent = 0;
        for (const l of g.ledger) {
          if (new Date(l.created_at).getTime() < since) continue;
          if (l.kind === "contact" || l.kind === "application") {
            spent -= l.amount;
            who.add(l.user_id);
          } else if (l.kind === "refund") spent -= l.amount;
        }
        const signups = g.users.filter((u) => new Date(u.created_at).getTime() >= since).length;
        return [String(span), { spent, spenders: who.size, signups }];
      }),
    ),
    top: {
      contacts: top(tally.contact).map(([id, n]) => {
        const c = contacts.find((x) => x.id === id);
        return { id, n, label: c?.role ?? "Contact retiré", club: clubs.find((x) => x.id === c?.clubId)?.name ?? "" };
      }),
      clubs: top(clubTally).map(([id, n]) => ({ id, n, label: clubs.find((x) => x.id === id)?.name ?? "Club retiré" })),
      opportunities: top(tally.application).map(([id, n]) => {
        const o = opportunities.find((x) => x.id === id);
        return { id, n, label: o ? `${o.title} · ${o.club}` : "Opportunité retirée" };
      }),
    },
  };
}

/** Every account with what the team needs to help a player: offer, balance, activity. */
export async function adminPlayers(fresh = false): Promise<PlayerRow[]> {
  const g = await gathered(fresh);
  const balance = new Map<string, number>();
  const spent = new Map<string, number>();
  const bought = new Map<string, number>();
  for (const l of g.ledger) {
    balance.set(l.user_id, (balance.get(l.user_id) ?? 0) + l.amount);
    if (l.kind === "contact" || l.kind === "application" || l.kind === "refund")
      spent.set(l.user_id, (spent.get(l.user_id) ?? 0) - l.amount);
    if (l.kind === "pack") bought.set(l.user_id, (bought.get(l.user_id) ?? 0) + l.amount);
  }
  const count = (type: string) => {
    const map = new Map<string, number>();
    for (const p of g.purchases) if (p.item_type === type) map.set(p.user_id, (map.get(p.user_id) ?? 0) + 1);
    return map;
  };
  const unlocked = count("contact");
  const applied = count("application");
  const subs = new Map(g.subs.map((s) => [s.user_id, s]));
  const profiles = new Set(g.profiles.map((p) => p.user_id));
  return g.users
    .map((u) => {
      const s = subs.get(u.id);
      const live = s && isActiveStatus(s.status);
      return {
        id: u.id,
        email: u.email ?? "",
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at ?? null,
        plan: live ? s.plan : null,
        status: s?.status ?? null,
        periodEnd: live ? s.current_period_end : null,
        cancelAtPeriodEnd: Boolean(live && s.cancel_at_period_end),
        balance: balance.get(u.id) ?? 0,
        spent: spent.get(u.id) ?? 0,
        bought: bought.get(u.id) ?? 0,
        unlocked: unlocked.get(u.id) ?? 0,
        applications: applied.get(u.id) ?? 0,
        hasProfile: profiles.has(u.id),
        role: isOwner(u as User) ? ("owner" as const) : isAdmin(u as User) ? ("admin" as const) : null,
        confirmed: Boolean(u.email_confirmed_at),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
