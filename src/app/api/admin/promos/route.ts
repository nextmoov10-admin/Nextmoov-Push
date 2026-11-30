import type Stripe from "stripe";
import { requireAdmin } from "@/lib/server/content";
import { getStripe } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const refuse = (message: string, status = 400) => reply({ error: "invalid", message }, status);

export type PromoRow = {
  id: string;
  code: string;
  active: boolean;
  percentOff: number | null;
  amountOffCents: number | null;
  duration: "once" | "repeating" | "forever";
  months: number | null;
  used: number;
  max: number | null;
  expiresAt: string | null;
  firstPurchaseOnly: boolean;
  createdAt: string;
};

function row(p: Stripe.PromotionCode): PromoRow {
  const coupon = typeof p.promotion.coupon === "object" ? p.promotion.coupon : null;
  return {
    id: p.id,
    code: p.code,
    active: p.active && (coupon?.valid ?? true),
    percentOff: coupon?.percent_off ?? null,
    amountOffCents: coupon?.amount_off ?? null,
    duration: (coupon?.duration ?? "once") as PromoRow["duration"],
    months: coupon?.duration_in_months ?? null,
    used: p.times_redeemed,
    max: p.max_redemptions,
    expiresAt: p.expires_at ? new Date(p.expires_at * 1000).toISOString() : null,
    firstPurchaseOnly: Boolean(p.restrictions?.first_time_transaction),
    createdAt: new Date(p.created * 1000).toISOString(),
  };
}

/** The promotion codes, newest first. They live at Stripe: the payment page applies them. */
export async function GET(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    const list = await getStripe().promotionCodes.list({ limit: 100, expand: ["data.promotion.coupon"] });
    return reply({ promos: list.data.map(row) });
  } catch (e) {
    console.error(`admin promos: ${(e as Error).message.slice(0, 120)}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}

export async function POST(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return refuse("Demande illisible.");
  }
  const stripe = getStripe();
  try {
    if (body.action === "stop" || body.action === "resume") {
      if (typeof body.id !== "string" || !/^promo_\w+$/.test(body.id)) return refuse("Code inconnu.");
      const updated = await stripe.promotionCodes.update(body.id, {
        active: body.action === "resume",
        expand: ["promotion.coupon"],
      });
      return reply({ promo: row(updated) });
    }
    if (body.action !== "create") return refuse("Action inconnue.");

    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (!/^[A-Z0-9]{4,20}$/.test(code)) return refuse("Code : 4 à 20 lettres ou chiffres, sans espace ni accent.");
    const kind = body.kind === "amount" ? "amount" : "percent";
    const value = body.value;
    if (typeof value !== "number" || !Number.isFinite(value)) return refuse("Réduction : un nombre.");
    if (kind === "percent" && (!Number.isInteger(value) || value < 1 || value > 100))
      return refuse("Réduction : un pourcentage entier entre 1 et 100.");
    if (kind === "amount" && (value < 0.5 || value > 100)) return refuse("Réduction : entre 0,50 € et 100 €.");
    const duration = body.duration === "forever" ? "forever" : body.duration === "repeating" ? "repeating" : "once";
    const months = body.months;
    if (duration === "repeating" && (typeof months !== "number" || !Number.isInteger(months) || months < 1 || months > 24))
      return refuse("Durée : entre 1 et 24 mois.");
    const max = body.max;
    if (max !== undefined && max !== null && (typeof max !== "number" || !Number.isInteger(max) || max < 1 || max > 100_000))
      return refuse("Nombre d’utilisations : un entier positif.");
    let expires: number | undefined;
    if (typeof body.expires === "string" && body.expires) {
      // The code works until the end of the chosen day, Paris time.
      const end = new Date(`${body.expires}T23:59:59+01:00`).getTime();
      if (Number.isNaN(end) || end < Date.now()) return refuse("Date de fin : une date à venir.");
      expires = Math.floor(end / 1000);
    }

    const coupon = await stripe.coupons.create({
      name: `Code ${code}`,
      ...(kind === "percent" ? { percent_off: value } : { amount_off: Math.round(value * 100), currency: "eur" }),
      duration,
      ...(duration === "repeating" ? { duration_in_months: months as number } : {}),
      metadata: { created_by: user.id, origin: "admin" },
    });
    const created = await stripe.promotionCodes.create({
      promotion: { type: "coupon", coupon: coupon.id },
      code,
      ...(typeof max === "number" ? { max_redemptions: max } : {}),
      ...(expires ? { expires_at: expires } : {}),
      ...(body.firstPurchaseOnly === true ? { restrictions: { first_time_transaction: true } } : {}),
      expand: ["promotion.coupon"],
    });
    console.log(`admin promo: ${code} created by ${user.id}`);
    return reply({ promo: row(created) });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (err.code === "resource_already_exists" || /already exists/i.test(err.message ?? ""))
      return refuse("Ce code existe déjà. Choisis-en un autre, ou réactive l’ancien.", 409);
    console.error(`admin promos: ${(err.message ?? "").slice(0, 120)}`);
    return reply({ error: "service_unavailable" }, 503);
  }
}
