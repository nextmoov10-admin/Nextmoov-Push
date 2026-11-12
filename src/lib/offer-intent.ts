import { packs, plans, type PackId, type PlanId } from "./plans";

export type OfferId = PlanId | PackId;

const key = "nextmove.offer.intent";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function isOffer(value: unknown): value is OfferId {
  return (
    typeof value === "string" &&
    (Object.hasOwn(plans, value) || Object.hasOwn(packs, value))
  );
}

/** Remembered through sign-up: the confirmation e-mail comes back in a new tab. */
export function saveOfferIntent(offer: OfferId) {
  try {
    localStorage.setItem(key, JSON.stringify({ offer, at: Date.now() }));
  } catch {}
}

/** Reads once: a cancelled payment must not start again on the next visit. */
export function takeOfferIntent(): OfferId | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as {
      offer?: unknown;
      at?: number;
    } | null;
    localStorage.removeItem(key);
    if (!saved || !isOffer(saved.offer)) return null;
    if (Date.now() - (saved.at ?? 0) > MAX_AGE_MS) return null;
    return saved.offer;
  } catch {
    return null;
  }
}
