import { Request, Response } from "express";
import Stripe from "stripe";
import prisma from "../lib/prisma.js";
import { createLogger } from "../lib/logger.js";

const log = createLogger("stripeWebhook");

export const stripeWebhook = async (request: Request, response: Response) => {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);

  const endPointSecret = process.env.STRIPE_WEBHOOK_SECRET as string;

  const signature = request.headers["stripe-signature"] as string;

  let event: Stripe.Event;

  if (!endPointSecret || !signature) {
    log.warn("Missing STRIPE_WEBHOOK_SECRET or stripe-signature header", {
      hasSecret: Boolean(endPointSecret),
      hasSignature: Boolean(signature),
    });
    return response.sendStatus(400);
  }

  // Verify webhook signature
  try {
    event = stripe.webhooks.constructEvent(
      request.body,
      signature,
      endPointSecret,
    );
  } catch (error: any) {
    log.warn("Webhook signature verification failed", error.message);
    return response.sendStatus(400);
  }

  log.info("Webhook received", { type: event.type, id: event.id });

  try {
    // Handle the event
    switch (event.type) {
      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object;
        const sessionList = await stripe.checkout.sessions.list({
          payment_intent: paymentIntent.id,
        });

        const session = sessionList.data[0];
        const transactionId = session?.metadata?.transactionId;
        const appId = session?.metadata?.appId;

        // Not one of our checkouts (other app on this Stripe account, or no
        // Checkout session). Acknowledge with 200 so Stripe doesn't keep retrying.
        if (appId !== "StackForge" || !transactionId) {
          log.info("Ignoring payment_intent.succeeded: not a StackForge checkout", {
            paymentIntentId: paymentIntent.id,
            hasSession: Boolean(session),
            appId,
          });
          break;
        }

        // Mark paid + add credits atomically. The `isPaid: false` guard makes
        // duplicate deliveries / retries safe (credits are added only once).
        await prisma.$transaction(async (tx) => {
          const claimed = await tx.transaction.updateMany({
            where: { id: transactionId, isPaid: false },
            data: { isPaid: true },
          });

          if (claimed.count === 0) {
            log.warn("Transaction already paid or not found, skipping", {
              transactionId,
            });
            return;
          }

          const transaction = await tx.transaction.findUniqueOrThrow({
            where: { id: transactionId },
          });

          await tx.user.update({
            where: { id: transaction.userId },
            data: { credits: { increment: transaction.credits } },
          });

          log.info("Credits added", {
            transactionId,
            userId: transaction.userId,
            credits: transaction.credits,
          });
        });
        break;
      }

      case "payment_method.attached": {
        // Nothing to do for now
        break;
      }

      default:
        log.debug(`Unhandled event type ${event.type}`);
    }

    // Always acknowledge so Stripe stops retrying
    return response.json({ received: true });
  } catch (error: any) {
    // Real failure (DB/Stripe API): return 500 so Stripe retries later
    log.error(`Webhook handling failed for ${event.type}`, error);
    return response.sendStatus(500);
  }
};
