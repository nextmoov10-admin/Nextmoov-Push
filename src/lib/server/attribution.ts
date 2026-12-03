import "server-only";
import type Stripe from "stripe";
import { ATTRIB_KEYS, cleanAttrib, fromPerfmaster, type Attrib } from "@/lib/attribution";
import { plans, type PlanId } from "@/lib/plans";
import { getAdmin } from "./admin";
import { getStripe } from "./stripe";

/**
 * Attribution on the server: kept once per player (first touch), copied onto the Stripe
 * payment, and reported to PERFMASTER when the player came from there.
 * Nothing here may break a sign-up, a payment or the webhook: every failure is only logged.
 */

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "unknown error");

/** The keys Stripe carries, only those present. */
const STRIPE_KEYS = ["pm_pid", "pm_src", "utm_source", "utm_medium", "utm_campaign", "utm_content"] as const;
export function attribMetadata(a: Partial<Record<string, unknown>> | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of STRIPE_KEYS) {
    const v = a?.[key];
    if (typeof v === "string" && v) out[key] = v.slice(0, 160);
  }
  return out;
}

/**
 * Keeps the attribution of a player, unless one is already kept. True when this call stored it.
 * Never throws (a missing table only means nothing is kept).
 */
export async function keepAttribution(userId: string, raw: unknown): Promise<boolean> {
  const a = cleanAttrib(raw);
  if (!a) return false;
  const utm: Record<string, string> = { landing: a.landing };
  for (const key of ATTRIB_KEYS) if (a[key]) utm[key] = a[key]!;
  try {
    const { data, error } = await getAdmin()
      .from("user_attribution")
      .upsert(
        { user_id: userId, pm_pid: a.pm_pid ?? null, pm_src: a.pm_src ?? null, utm, attrib_at: new Date(a.at).toISOString() },
        { onConflict: "user_id", ignoreDuplicates: true },
      )
      .select("user_id");
    if (error) throw new Error(`${error.code} ${error.message}`);
    return (data?.length ?? 0) > 0;
  } catch (error) {
    console.error(`attribution keep: ${messageOf(error)}`);
    return false;
  }
}

/** The kept attribution of a player, as flat keys; null when none (or the table is missing). */
export async function keptAttribution(userId: string): Promise<Record<string, string> | null> {
  try {
    const { data, error } = await getAdmin()
      .from("user_attribution")
      .select("pm_pid, pm_src, utm")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(`${error.code} ${error.message}`);
    if (!data) return null;
    const utm = (data.utm ?? {}) as Record<string, string>;
    return { ...utm, ...(data.pm_pid ? { pm_pid: data.pm_pid } : {}), ...(data.pm_src ? { pm_src: data.pm_src } : {}) };
  } catch (error) {
    console.error(`attribution read: ${messageOf(error)}`);
    return null;
  }
}

// ——— Prefill from PERFMASTER ———

const PREFILL = "https://swredmmyskevpqridryl.supabase.co/rest/v1/rpc/nextmoov_prefill";
const cleanName = (v: unknown) =>
  typeof v === "string" ? v.replace(/[^\p{L}\s'’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40) : "";

/**
 * What PERFMASTER already knows about this path id (e-mail, first name), to spare the player
 * typing it again. 2 s at most; {} on any failure. The answer is never logged.
 */
export async function prefillFromPerfmaster(pid: string): Promise<{ email?: string; prenom?: string }> {
  const key = process.env.SUPABASE_PERFMASTER_ANON_KEY;
  const token = process.env.PERFMASTER_CONVERSION_TOKEN;
  if (!key || !token || !/^[A-Za-z0-9_-]{8,64}$/.test(pid)) return {};
  try {
    const res = await fetch(PREFILL, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p: { token, pid } }),
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) {
      console.error(`perfmaster prefill: ${res.status}`);
      return {};
    }
    const body = (await res.json().catch(() => null)) as { ok?: boolean; email?: unknown; prenom?: unknown } | null;
    if (!body?.ok) return {};
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 160) : "";
    const prenom = cleanName(body.prenom);
    return {
      ...(/^[^\s@,;<>()]+@[^\s@,;<>()]+\.[a-z]{2,}$/.test(email) ? { email } : {}),
      ...(prenom.length >= 2 ? { prenom } : {}),
    };
  } catch (error) {
    console.error(`perfmaster prefill: ${messageOf(error)}`);
    return {};
  }
}

// ——— Reporting to PERFMASTER ———

const ENDPOINT = "https://swredmmyskevpqridryl.supabase.co/rest/v1/rpc/nextmoov_conversion";
type PmEvent = "paid" | "renewal" | "refund" | "cancel" | "signup" | "checkout_start";

const planName = (product: string | undefined) =>
  product && Object.hasOwn(plans, product) ? plans[product as PlanId].name.toLowerCase() : undefined;

/** Sends one event to PERFMASTER. 3 s at most, never throws; skipped when the keys are not set. */
export async function reportToPerfmaster(event: {
  event: PmEvent;
  meta: Partial<Record<string, string>>;
  plan?: string;
  amountCents?: number | null;
  stripeEventId: string;
  sessionId?: string | null;
  customerId?: string | null;
  /** First name, sent with the sign-up only. */
  prenom?: string | null;
}): Promise<void> {
  const key = process.env.SUPABASE_PERFMASTER_ANON_KEY;
  const token = process.env.PERFMASTER_CONVERSION_TOKEN;
  if (!key || !token || !fromPerfmaster(event.meta)) return;
  const m = event.meta;
  const p = {
    token,
    event: event.event,
    pid: m.pm_pid ?? null,
    pm_src: m.pm_src ?? null,
    // The player's e-mail stays at NextMoov: PERFMASTER gets the path id and the sale, never the address.
    email: null,
    ...(event.prenom ? { prenom: event.prenom } : {}),
    plan: planName(event.plan) ?? null,
    amount_cents: event.amountCents ?? null,
    currency: "eur",
    stripe_event_id: event.stripeEventId,
    stripe_session_id: event.sessionId ?? null,
    stripe_customer_id: event.customerId ?? null,
    utm: {
      utm_source: m.utm_source ?? null,
      utm_medium: m.utm_medium ?? null,
      utm_campaign: m.utm_campaign ?? null,
      utm_content: m.utm_content ?? null,
      pm_src: m.pm_src ?? null,
    },
  };
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p }),
      signal: AbortSignal.timeout(3000),
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; doublon?: boolean; raison?: string } | null;
    if (!res.ok || !body?.ok) console.error(`perfmaster ${event.event} ${event.stripeEventId}: ${res.status} ${body?.raison ?? ""}`);
    else if (body.doublon) console.info(`perfmaster ${event.event} ${event.stripeEventId}: doublon`);
  } catch (error) {
    console.error(`perfmaster ${event.event} ${event.stripeEventId}: ${messageOf(error)}`);
  }
}

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

/** The metadata of the customer's latest subscription that carries an attribution. */
async function subscriptionMeta(customerId: string | null): Promise<Stripe.Metadata | null> {
  if (!customerId) return null;
  const subs = await getStripe().subscriptions.list({ customer: customerId, status: "all", limit: 10 });
  return subs.data.find((s) => fromPerfmaster(s.metadata))?.metadata ?? null;
}

/**
 * Called by the Stripe webhook after its own work succeeded. Reports paid, renewal, refund and
 * cancel to PERFMASTER when the payment carries a PERFMASTER origin. Never throws.
 */
export async function reportStripeEvent(event: Stripe.Event): Promise<void> {
  if (!process.env.SUPABASE_PERFMASTER_ANON_KEY || !process.env.PERFMASTER_CONVERSION_TOKEN) return;
  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        if (!fromPerfmaster(s.metadata)) return;
        return reportToPerfmaster({
          event: "paid",
          meta: s.metadata ?? {},
          plan: s.metadata?.product,
          amountCents: s.amount_total,
          stripeEventId: event.id,
          sessionId: s.id,
          customerId: idOf(s.customer),
        });
      }
      case "invoice.paid": {
        const invoice = event.data.object;
        if (invoice.billing_reason !== "subscription_cycle") return;
        const meta = invoice.parent?.subscription_details?.metadata ?? null;
        if (!fromPerfmaster(meta)) return;
        return reportToPerfmaster({
          event: "renewal",
          meta: meta ?? {},
          plan: meta?.product,
          amountCents: invoice.amount_paid,
          stripeEventId: event.id,
          customerId: idOf(invoice.customer),
        });
      }
      case "charge.refunded": {
        const charge = event.data.object;
        const customerId = idOf(charge.customer);
        const meta = await subscriptionMeta(customerId);
        if (!fromPerfmaster(meta)) return;
        return reportToPerfmaster({
          event: "refund",
          meta: meta ?? {},
          plan: meta?.product,
          amountCents: charge.amount_refunded,
          stripeEventId: event.id,
          customerId,
        });
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        if (!fromPerfmaster(sub.metadata)) return;
        const customerId = idOf(sub.customer);
        return reportToPerfmaster({
          event: "cancel",
          meta: sub.metadata,
          plan: sub.metadata.product,
          amountCents: 0,
          stripeEventId: event.id,
          customerId,
        });
      }
    }
  } catch (error) {
    console.error(`perfmaster ${event.type} ${event.id}: ${messageOf(error)}`);
  }
}
