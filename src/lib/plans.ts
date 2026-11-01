// Offer grid shared by client and server. No secrets here.
export type PlanId = "starter" | "medium" | "premium";
export type PackId = "pack_10" | "pack_25" | "pack_50";

export const plans: Record<
  PlanId,
  {
    name: string;
    priceCents: number;
    moves: number;
    lockerAccess: boolean;
    lookupKey: string;
  }
> = {
  starter: {
    name: "Starter",
    priceCents: 999,
    moves: 12,
    lockerAccess: false,
    lookupKey: "nextmove_starter_monthly",
  },
  medium: {
    name: "Medium",
    priceCents: 1499,
    moves: 20,
    lockerAccess: true,
    lookupKey: "nextmove_medium_monthly",
  },
  premium: {
    name: "Premium",
    priceCents: 2999,
    moves: 45,
    lockerAccess: true,
    lookupKey: "nextmove_premium_monthly",
  },
};

export const packs: Record<
  PackId,
  { moves: number; priceCents: number; lookupKey: string }
> = {
  pack_10: { moves: 10, priceCents: 1000, lookupKey: "nextmove_pack_10" },
  pack_25: { moves: 25, priceCents: 2500, lookupKey: "nextmove_pack_25" },
  pack_50: { moves: 50, priceCents: 5000, lookupKey: "nextmove_pack_50" },
};

/** "9,99 €", "10 €": no decimals on a round amount. */
export function formatPrice(cents: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function isActiveStatus(status: string): boolean {
  return status === "active" || status === "trialing" || status === "past_due";
}

export function hasLockerAccess(
  plan: PlanId | null,
  status: string | null,
): boolean {
  return (
    plan !== null &&
    status !== null &&
    isActiveStatus(status) &&
    plans[plan].lockerAccess
  );
}
