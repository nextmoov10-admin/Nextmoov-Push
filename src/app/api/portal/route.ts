import { requireUser } from "@/lib/server/auth";
import { customerIsGone, forgetCustomer, knownCustomer } from "@/lib/server/customers";
import { siteUrl } from "@/lib/server/site";
import { getStripe } from "@/lib/server/stripe";

/** Opens the Stripe customer portal for a player who already has a customer. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  try {
    const site = siteUrl();
    const customer = await knownCustomer(user.id);
    if (customer && (await customerIsGone(customer)))
      await forgetCustomer(user.id, customer);
    else if (customer) {
      const session = await getStripe().billingPortal.sessions.create({
        customer,
        locale: "fr",
        return_url: `${site}/app/#dashboard`,
      });
      return Response.json({ url: session.url });
    }
    return Response.json({ error: "no_customer" }, { status: 404 });
  } catch (error) {
    console.error(
      `portal: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return Response.json({ error: "payment_unavailable" }, { status: 502 });
  }
}
