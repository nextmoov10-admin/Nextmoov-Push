import { cleanAttrib } from "@/lib/attribution";
import { attribMetadata, keepAttribution, keptAttribution } from "@/lib/server/attribution";
import { checkoutTerms, consentRecord } from "@/lib/server/terms";
import { isActiveStatus, plans, type PlanId } from "@/lib/plans";
import { getAdmin } from "@/lib/server/admin";
import { requireUser } from "@/lib/server/auth";
import { ensureCustomer } from "@/lib/server/customers";
import { reply } from "@/lib/server/path-orders";
import { tooMany } from "@/lib/server/rate-limit";
import { siteUrl } from "@/lib/server/site";
import { getStripe, priceIdFor } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
const idOf = (v: unknown) => (typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(v) ? v : "");

/**
 * End of the public path: a subscription is paid before any account exists.
 * The account is opened here from the e-mail alone; its owner gets in afterwards
 * through a link sent to that address, so nobody else can take it.
 */
export async function POST(request: Request) {
  if (tooMany(request, 12, "path-checkout")) return reply({ error: "too_many" }, 429);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  // Signed in on the path (Google, Apple, e-mail link): the account already exists and is theirs.
  let signedIn: { id: string; email: string } | null = null;
  if (request.headers.get("authorization")) {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    if (user.email) signedIn = { id: user.id, email: user.email.toLowerCase() };
  }
  const email = signedIn?.email ?? text(body?.email, 160).toLowerCase();
  // Letters only: the name is shown on the payment page, where Stripe would turn « [x](https://…) » into a link.
  const firstName = text(body?.firstName, 40).replace(/[^\p{L}\s'’-]/gu, "").replace(/\s+/g, " ").trim();
  const plan = Object.hasOwn(plans, String(body?.plan)) ? (body.plan as PlanId) : null;
  const payer = body?.payer === "parent" ? "parent" : "self";
  if (!/^[^\s@,;<>()]+@[^\s@,;<>()]+\.[a-z]{2,}$/.test(email)) return reply({ error: "bad_email" }, 400);
  if (!plan) return reply({ error: "unknown_product" }, 400);
  if (payer === "parent" && firstName.length < 2) return reply({ error: "bad_name" }, 400);

  const admin = getAdmin();
  try {
    // Someone who started here and did not pay comes back to the same account.
    const { data: order, error: orderError } = await admin
      .from("path_orders")
      .select("user_id")
      .eq("email", email)
      .maybeSingle();
    if (orderError) throw new Error(`path_orders read: ${orderError.code}`);
    let userId = signedIn?.id ?? (order?.user_id as string | undefined);
    if (userId) {
      const { data: sub, error } = await admin
        .from("subscriptions")
        .select("status")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw new Error(`subscriptions read: ${error.code}`);
      if (sub && isActiveStatus(sub.status)) return reply({ error: "account_exists" }, 409);
    } else {
      const created = await admin.auth.admin.createUser({
        email,
        email_confirm: false,
        user_metadata: { first_name: firstName, via: "path" },
      });
      if (created.error) {
        // An account made the usual way: its owner signs in and subscribes from there.
        if (created.error.status === 422 || /already/i.test(created.error.message))
          return reply({ error: "account_exists" }, 409);
        throw new Error(`createUser: ${created.error.status}`);
      }
      userId = created.data.user.id;
      const { error } = await admin.from("path_orders").insert({ email, user_id: userId });
      if (error) throw new Error(`path_orders write: ${error.code}`);
    }

    const [customer, price] = await Promise.all([
      ensureCustomer(userId, email),
      priceIdFor(plans[plan].lookupKey),
    ]);
    const stripe = getStripe();
    if ((await stripe.subscriptions.list({ customer, status: "all", limit: 20 })).data.some((s) => isActiveStatus(s.status)))
      return reply({ error: "account_exists" }, 409);
    // One open payment page per person: an older choice must not be paid as well.
    const open = await stripe.checkout.sessions.list({ customer, status: "open", limit: 20 });
    await Promise.all(open.data.map((s) => stripe.checkout.sessions.expire(s.id).catch(() => {})));

    // Where the player came from: what their account kept, else the cookie sent with this request.
    // Stripe only carries it (metadata): nothing changes for the buyer, the parent's page included.
    if (body?.attrib) await keepAttribution(userId, body.attrib);
    const origin = attribMetadata((await keptAttribution(userId)) ?? cleanAttrib(body?.attrib));
    const site = siteUrl();
    const club = idOf(body?.club);
    const contact = idOf(body?.contact);
    const metadata = { user_id: userId, product: plan, ...origin };
    const back = new URLSearchParams({ ...(club ? { club } : {}), ...(contact ? { contact } : {}), etape: "acces" });
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      client_reference_id: userId,
      customer,
      line_items: [{ price, quantity: 1 }],
      locale: "fr",
      allow_promotion_codes: true,
      custom_text: checkoutTerms(site, payer === "parent" ? "parent" : "self", firstName),
      metadata: { ...metadata, ...consentRecord(payer === "parent" ? "parent" : "self"), via: "path", payer, first_name: firstName, club, contact },
      subscription_data: { metadata },
      success_url: `${site}/bienvenue/?s={CHECKOUT_SESSION_ID}`,
      cancel_url:
        payer === "parent" ? `${site}/parent/?s={CHECKOUT_SESSION_ID}` : `${site}/decouvrir/?${back}`,
    });
    if (!session.url) throw new Error("session without url");
    return reply({ url: session.url, parent: `${site}/parent/?s=${session.id}` });
  } catch (error) {
    console.error(`path checkout: ${error instanceof Error ? error.message : "unknown error"}`);
    return reply({ error: "payment_unavailable" }, 502);
  }
}
