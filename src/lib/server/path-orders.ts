import "server-only";
import type Stripe from "stripe";
import { clubs, contacts } from "@/lib/catalogue";
import { plans, type PlanId } from "@/lib/plans";
import { getAdmin } from "./admin";
import { serverCatalogue } from "./content";

export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** What a payment page may say about an order: names, never a coordinate. */
export async function describeOrder(session: Stripe.Checkout.Session) {
  const m = session.metadata ?? {};
  const plan = Object.hasOwn(plans, m.product ?? "") ? (m.product as PlanId) : null;
  let all = { clubs, contacts };
  try {
    all = await serverCatalogue();
  } catch {
    // The built-in catalogue is enough to name a club.
  }
  const club = all.clubs.find((c) => c.id === m.club);
  const contact = all.contacts.find((c) => c.id === m.contact && c.clubId === m.club);
  return {
    plan,
    firstName: m.first_name ?? "",
    payer: m.payer === "parent" ? "parent" : "self",
    club: club ? { id: club.id, name: club.name, logo: club.logo ?? null, initials: club.initials } : null,
    role: contact?.role ?? "",
  };
}

/**
 * The contact chosen on the path comes with the subscription: once the page is
 * paid, it is unlocked for the player without spending a Move. Asking twice
 * changes nothing.
 */
export async function grantChosenContact(session: Stripe.Checkout.Session): Promise<void> {
  const m = session.metadata ?? {};
  if (m.via !== "path" || session.status !== "complete" || !m.user_id || !m.contact) return;
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return;
  const contact = (await serverCatalogue()).contacts.find((c) => c.id === m.contact);
  if (!contact) return;
  // Once per account, whatever became of it: a contact reported and refunded afterwards must
  // not come back for free by showing the same paid page again.
  const given = await getAdmin().from("moves_ledger").select("id").eq("user_id", m.user_id).like("label", "Contact inclus%").limit(1);
  if (given.error) throw new Error(`grant contact: ${given.error.code}`);
  if (given.data.length) return;
  const { error } = await getAdmin().rpc("spend_moves", {
    p_user: m.user_id,
    p_type: "contact",
    p_id: contact.id,
    p_moves: 0,
    p_label: `Contact inclus · ${contact.role}`,
  });
  if (error) throw new Error(`grant contact: ${error.code}`);
}
