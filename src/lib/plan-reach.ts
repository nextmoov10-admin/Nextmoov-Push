import { contacts, flatPrice } from "./catalogue";
import { CONTACT_MOVES } from "./plans";

/**
 * What a month of Moovs is worth in contacts, from the real prices of the
 * catalogue: the fewest when only the dearest are picked, the most with the cheapest.
 */
export function planReach(moves: number): { low: number; high: number; cheapest: number; dearest: number } {
  const prices = contacts.map((c) => c.cost).filter((cost) => cost > 0);
  // Before the published catalogue has loaded the list is empty: the real catalogue has one price.
  const cheapest = prices.length ? Math.min(...prices) : flatPrice ? CONTACT_MOVES : 2;
  const dearest = prices.length ? Math.max(...prices) : flatPrice ? CONTACT_MOVES : 4;
  return { low: Math.floor(moves / dearest), high: Math.floor(moves / cheapest), cheapest, dearest };
}
export const reachText = (moves: number) => {
  const { low, high } = planReach(moves);
  return low === high ? `${high}` : `${low} à ${high}`;
};
