import type Stripe from "stripe";
import { reportStripeEvent } from "@/lib/server/attribution";
import { handleStripeEvent } from "@/lib/server/billing";
import { getStripe } from "@/lib/server/stripe";

const reply = (status: number) =>
  Response.json({ received: status === 200 }, { status });

// The message only: Stripe errors carry the whole request and response.
const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "unknown error";

/** Stripe calls this. Signature checked on the raw body; a 500 makes Stripe retry. */
export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return reply(400);
  const body = await request.text();

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET missing.");
    try {
      event = stripe.webhooks.constructEvent(body, signature, secret);
    } catch {
      return reply(400);
    }
  } catch (error) {
    console.error(`stripe webhook: configuration: ${messageOf(error)}`);
    return reply(500);
  }

  try {
    await handleStripeEvent(event);
  } catch (error) {
    console.error(
      `stripe webhook: ${event.type} ${event.id} failed: ${messageOf(error)}`,
    );
    return reply(500);
  }
  // After our own work only: a sale from PERFMASTER is reported there (3 s at most, never fails the webhook).
  await reportStripeEvent(event);
  return reply(200);
}
