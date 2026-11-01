import { requireUser } from "@/lib/server/auth";
import { knownCustomer } from "@/lib/server/customers";
import { getStripe } from "@/lib/server/stripe";

/** Opens the Stripe customer portal for a player who already has a customer. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  try {
    const customer = await knownCustomer(user.id);
    if (!customer) return Response.json({ error: "no_customer" }, { status: 404 });
    const session = await getStripe().billingPortal.sessions.create({
      customer,
      locale: "fr",
      return_url: `${process.env.NEXT_PUBLIC_SITE_URL}/#dashboard`,
    });
    return Response.json({ url: session.url });
  } catch (error) {
    console.error(
      `portal: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return Response.json({ error: "payment_unavailable" }, { status: 502 });
  }
}
