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
    name: "Espoir",
    priceCents: 999,
    moves: 12,
    lockerAccess: false,
    lookupKey: "nextmove_starter_monthly",
  },
  medium: {
    name: "Titulaire",
    priceCents: 1499,
    moves: 20,
    lockerAccess: true,
    lookupKey: "nextmove_medium_monthly",
  },
  premium: {
    name: "International",
    priceCents: 2999,
    moves: 45,
    lockerAccess: true,
    lookupKey: "nextmove_premium_monthly",
  },
};

/** One Moov unlocks one contact, whoever it is. */
export const CONTACT_MOVES = 1;

/**
 * Top-ups. `moves` is what the webhook credits, bonus included; `bonus` is the
 * part offered on top of 1 Moov per euro. Bonuses stay below Starter's rate
 * (12 Moovs for 9,99 €) so a subscription is always the cheaper Moov.
 */
export const packs: Record<
  PackId,
  { moves: number; bonus: number; priceCents: number; lookupKey: string }
> = {
  pack_10: { moves: 10, bonus: 0, priceCents: 1000, lookupKey: "nextmove_pack_10" },
  pack_25: { moves: 27, bonus: 2, priceCents: 2500, lookupKey: "nextmove_pack_25" },
  pack_50: { moves: 55, bonus: 5, priceCents: 5000, lookupKey: "nextmove_pack_50" },
};

/** The top-up flagged "Meilleure offre": the lowest price per Moov. */
export const bestPack: PackId = "pack_50";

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

/** One line per offer, the same on the sales page and in the offers window. */
export const planCopy: Record<PlanId, string> = {
  starter: "Pour contacter tes premiers clubs.",
  medium: "Pour démarcher sérieusement toute ta zone.",
  premium: "Pour viser large, jusqu’à l’étranger.",
};
/** What every subscription gives, whatever the offer. */
export const planIncluded = [
  "Tous les clubs du Réseau",
  "Ta carte joueur et ton CV à télécharger",
  "Le suivi de tes démarches",
];
