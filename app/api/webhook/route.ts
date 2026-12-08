import Stripe from "stripe";
import { NextResponse } from "next/server";
import { plans, type Pack } from "@/data/site";
import { getPacksMerged } from "@/lib/packs-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { packHasPdf } from "@/lib/entitlements";
import {
    getPlanIdFromSubscription,
    getSubscriptionPeriodEnd
} from "@/lib/subscriptions";
import { grantCreditsForSubscription } from "@/lib/membership-credits";
import { logAdminAction } from "@/lib/admin-audit";
import { REFUND_REVOKES_ACCESS, revokeDownloadsForSession } from "@/lib/refunds";
import {
    sendMembershipConfirmationEmail,
    sendPackPurchaseEmail
} from "@/lib/email";

function getEnvironmentVariable(name: string): string {
    const value = process.env[name];

    if (!value) {
        throw new Error(`Missing environment variable: ${name}`);
    }

    return value;
}

const stripe = new Stripe(getEnvironmentVariable("STRIPE_SECRET_KEY"));
const webhookSecret = getEnvironmentVariable("STRIPE_WEBHOOK_SECRET");

async function saveSubscription(
    subscription: Stripe.Subscription
): Promise<void> {
    const userId = subscription.metadata.user_id;
    const email = subscription.metadata.email;
    const customerId =
        typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer.id;

        // Grant pack credits from the membership ledger whenever the subscription
    // is in an active state (created, renewed or upgraded). Idempotent per
    // billing period, so duplicate webhook deliveries are safe.
    const activeStatuses = ["active", "trialing", "past_due"];
    const periodStart = subscription.items.data[0]?.current_period_start;

    if (activeStatuses.includes(subscription.status) && periodStart && email) {
        try {
            await grantCreditsForSubscription({
                email,
                planId: getPlanIdFromSubscription(subscription),
                periodStart
            });
        } catch (error) {
            console.error("Unable to grant membership credits:", error);
        }
    }

if (!userId || !email) {
        console.error("Subscription metadata is incomplete:", {
            subscriptionId: subscription.id,
            hasUserId: Boolean(userId),
            hasEmail: Boolean(email)
        });

        return;
    }

    const { error } = await supabaseAdmin
        .from("subscriptions")
        .upsert(
            {
                user_id: userId,
                email,
                stripe_customer_id: customerId,
                stripe_subscription_id: subscription.id,
                plan_id: getPlanIdFromSubscription(subscription),
                status: subscription.status,
                cancel_at_period_end: subscription.cancel_at_period_end,
                current_period_end: getSubscriptionPeriodEnd(subscription),
                updated_at: new Date().toISOString()
            },
            {
                onConflict: "stripe_subscription_id"
            }
        );

    if (error) {
        throw new Error(`Unable to save subscription: ${error.message}`);
    }
}

async function savePackDownloads(
    session: Stripe.Checkout.Session
): Promise<Pack[]> {
    const email =
        session.customer_details?.email ??
        session.customer_email;

    if (!email) {
        throw new Error("Checkout session has no customer email");
    }

    const singleSlug = session.metadata?.slug ?? "";

    let multiSlugs: string[] = [];

    if (session.metadata?.slugs) {
        try {
            const parsed = JSON.parse(session.metadata.slugs) as unknown;

            if (Array.isArray(parsed)) {
                multiSlugs = parsed.filter(
                    (slug): slug is string => typeof slug === "string"
                );
            }
        } catch {
            throw new Error("Invalid checkout slugs metadata");
        }
    }

    const slugs = singleSlug ? [singleSlug] : multiSlugs;
    const allPacks = await getPacksMerged();
    const matchedPacks = allPacks.filter(
        (pack) => slugs.includes(pack.id) && packHasPdf(pack)
    );

    if (!matchedPacks.length) {
        return matchedPacks;
    }

    const rows = matchedPacks.map((pack) => ({
        id: `${session.id}:${pack.id}`,
        title: pack.title,
        email,
        type: "pack" as const,
        source: "purchase" as const,
        created_at: new Date().toISOString(),
        pack_slug: pack.id,
        // Stored URL is intentionally null; the download endpoints re-sign a
        // fresh private Storage URL for the owner on every request.
        download_url: null
    }));

    const { error } = await supabaseAdmin
        .from("downloads")
        .upsert(rows);

    if (error) {
        // The `source` column is a newer migration. Fall back to inserting
        // without it so existing deployments keep recording pack downloads
        // even before the migration has been applied.
        const rowsWithoutSource = rows.map(({ source: _source, ...rest }) => {
            void _source;

            return rest;
        });

        const { error: fallbackError } = await supabaseAdmin
            .from("downloads")
            .upsert(rowsWithoutSource);

        if (fallbackError) {
            throw new Error(
                `Unable to save downloads: ${fallbackError.message}`
            );
        }
    }

    return matchedPacks;
}

/** Best-effort purchase email: attaches the PDFs and the Stripe receipt. */
async function sendPurchaseConfirmationEmail(
    session: Stripe.Checkout.Session,
    soldPacks: Pack[]
): Promise<void> {
    try {
        const email =
            session.customer_details?.email ?? session.customer_email;

        if (!email || !soldPacks.length) {
            return;
        }

        let receiptUrl: string | null = null;

        if (typeof session.payment_intent === "string") {
            try {
                const paymentIntent = await stripe.paymentIntents.retrieve(
                    session.payment_intent
                );

                receiptUrl =
                    (
                        paymentIntent as Stripe.PaymentIntent & {
                            receipt_url?: string | null;
                        }
                    ).receipt_url ?? null;
            } catch (error) {
                console.error("Unable to fetch payment receipt:", error);
            }
        }

        await sendPackPurchaseEmail({
            to: email,
            packs: soldPacks,
            amountTotalCents: session.amount_total,
            receiptUrl
        });
    } catch (error) {
        console.error("Purchase confirmation email failed:", error);
    }
}

/** Best-effort membership welcome email. */
async function sendMembershipConfirmationEmailBestEffort(
    session: Stripe.Checkout.Session
): Promise<void> {
    try {
        const email =
            session.customer_details?.email ??
            session.customer_email ??
            session.metadata?.email;

        const planId =
            session.metadata?.plan_id ?? session.metadata?.slug ?? "";

        const plan = plans.find((candidate) => candidate.id === planId);

        if (!email || !plan) {
            return;
        }

        await sendMembershipConfirmationEmail({
            to: email,
            planName: `${plan.name} Membership`
        });
    } catch (error) {
        console.error("Membership confirmation email failed:", error);
    }
}

async function saveMembershipDownload(
    session: Stripe.Checkout.Session
): Promise<void> {
    const email =
        session.customer_details?.email ??
        session.customer_email ??
        session.metadata?.email;

    const planId =
        session.metadata?.plan_id ??
        session.metadata?.slug ??
        "";

    const plan = plans.find((candidate) => candidate.id === planId);

    if (!email || !plan) {
        return;
    }

    const { error } = await supabaseAdmin
        .from("downloads")
        .upsert({
            id: `${session.id}:${plan.id}`,
            title: `${plan.name} Membership`,
            email,
            type: "membership",
            created_at: new Date().toISOString(),
            pack_slug: plan.id,
            download_url: null
        });

    if (error) {
        throw new Error(
            `Unable to save membership download: ${error.message}`
        );
    }
}

async function saveSubscriptionById(
    subscriptionId: string
): Promise<void> {
    try {
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        await saveSubscription(subscription);
    } catch (error) {
        // Stripe "Send test webhook" events reference fake IDs. Those must not
        // fail the endpoint (Stripe disables endpoints that keep erroring).
        const code = (error as { code?: string })?.code;

        if (code === "resource_missing") {
            console.warn(
                "Webhook references an unknown subscription (likely a test event):",
                subscriptionId
            );
            return;
        }

        throw error;
    }
}

export async function GET() {
    return NextResponse.json({
        ok: true,
        stripeKeyMode: process.env.STRIPE_SECRET_KEY?.startsWith("sk_live")
            ? "live"
            : "test",
        webhookSecretConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? null
    });
}

/**
 * Full refund of a pack purchase -> remove that session's download rows so the
 * buyer can no longer re-download. Partial refunds are left alone.
 * Stripe sends `charge.refunded` for both refunds created in the Dashboard and
 * via the API.
 */
async function handleChargeRefunded(charge: Stripe.Charge): Promise<void> {
    const fullyRefunded =
        charge.refunded === true || charge.amount_refunded >= charge.amount;

    console.warn("charge.refunded received:", {
        charge: charge.id,
        fullyRefunded,
        amount: charge.amount,
        amountRefunded: charge.amount_refunded
    });

    if (!fullyRefunded || !REFUND_REVOKES_ACCESS) {
        return;
    }

    const paymentIntentId =
        typeof charge.payment_intent === "string"
            ? charge.payment_intent
            : charge.payment_intent?.id ?? null;

    if (!paymentIntentId) {
        return;
    }

    const sessions = await stripe.checkout.sessions.list({
        payment_intent: paymentIntentId,
        limit: 5
    });
    const session = sessions.data[0];

    if (!session) {
        console.warn("No checkout session found for refunded charge", charge.id);
        return;
    }

    const revoked = await revokeDownloadsForSession(session.id);

    await logAdminAction({
        adminEmail: "system:stripe",
        action: "refund_revoked_downloads",
        entityType: "checkout_session",
        entityId: session.id,
        meta: { charge: charge.id, revoked }
    });

    console.warn(
        `Refund revoked ${revoked} download row(s) for session ${session.id}`
    );
}

/**
 * Chargeback (bank dispute): revoke access immediately — the money is held
 * pending the outcome and Stripe asks for evidence.
 */
async function handleDisputeCreated(dispute: Stripe.Dispute): Promise<void> {
    const disputeWithPaymentIntent = dispute as Stripe.Dispute & {
        payment_intent?: string | Stripe.PaymentIntent | null;
    };

    console.warn("charge.dispute.created:", {
        dispute: dispute.id,
        status: dispute.status,
        amount: dispute.amount
    });

    let paymentIntentId =
        typeof disputeWithPaymentIntent.payment_intent === "string"
            ? disputeWithPaymentIntent.payment_intent
            : disputeWithPaymentIntent.payment_intent?.id ?? null;

    if (!paymentIntentId) {
        const chargeId =
            typeof dispute.charge === "string"
                ? dispute.charge
                : dispute.charge?.id;

        if (chargeId) {
            const charge = await stripe.charges.retrieve(chargeId);
            paymentIntentId =
                typeof charge.payment_intent === "string"
                    ? charge.payment_intent
                    : charge.payment_intent?.id ?? null;
        }
    }

    if (!paymentIntentId) {
        return;
    }

    const sessions = await stripe.checkout.sessions.list({
        payment_intent: paymentIntentId,
        limit: 5
    });
    const session = sessions.data[0];

    if (!session) {
        console.warn("No checkout session found for disputed charge", dispute.id);
        return;
    }

    const revoked = await revokeDownloadsForSession(session.id);

    await logAdminAction({
        adminEmail: "system:stripe",
        action: "dispute_revoked_downloads",
        entityType: "checkout_session",
        entityId: session.id,
        meta: { dispute: dispute.id, revoked }
    });

    console.warn(
        `Dispute revoked ${revoked} download row(s) for session ${session.id}`
    );
}

async function recordConsentFromSession(
    session: Stripe.Checkout.Session
): Promise<void> {
    const acceptedAt = session.metadata?.consent_accepted_at;

    if (!acceptedAt) {
        return;
    }

    try {
        const email =
            session.customer_details?.email ??
            session.customer_email ??
            session.metadata?.email ??
            null;

        const { error } = await supabaseAdmin
            .from("checkout_consents")
            .upsert(
                {
                    session_id: session.id,
                    email,
                    user_id: session.metadata?.user_id || null,
                    kind:
                        session.mode === "subscription"
                            ? "membership"
                            : "pack",
                    consent_version:
                        session.metadata?.consent_version ?? "2026-11",
                    accepted_at: acceptedAt
                },
                { onConflict: "session_id" }
            );

        if (error && !error.message.toLowerCase().includes("does not exist")) {
            console.error("Unable to record checkout consent:", error.message);
        }
    } catch (error) {
        console.error("Unable to record checkout consent:", error);
    }
}

export async function POST(request: Request) {
    const signature = request.headers.get("stripe-signature");

    if (!signature) {
        return NextResponse.json(
            { error: "Missing Stripe signature" },
            { status: 400 }
        );
    }

    let event: Stripe.Event;

    try {
        const payload = await request.text();

        event = stripe.webhooks.constructEvent(
            payload,
            signature,
            webhookSecret
        );
    } catch (error) {
        console.error("Stripe webhook signature error:", error);

        return NextResponse.json(
            { error: "Invalid Stripe signature" },
            { status: 400 }
        );
    }

    try {
        switch (event.type) {
            case "checkout.session.completed": {
                const session = event.data.object as Stripe.Checkout.Session;

                // Persist the digital-content consent (email is only known here
                // for guest checkouts).
                await recordConsentFromSession(session);

                if (session.mode === "payment") {
                    const soldPacks = await savePackDownloads(session);
                    await sendPurchaseConfirmationEmail(session, soldPacks);
                }

                if (session.mode === "subscription") {
                    await saveMembershipDownload(session);
                    await sendMembershipConfirmationEmailBestEffort(session);

                    // Persist the subscription row too, so the account page can
                    // show it even if the lifecycle events are delayed/missed.
                    if (session.subscription) {
                        const subscriptionId =
                            typeof session.subscription === "string"
                                ? session.subscription
                                : session.subscription.id;

                        await saveSubscriptionById(subscriptionId);
                    }
                }

                break;
            }

            case "customer.subscription.created":
            case "customer.subscription.updated":
            case "customer.subscription.deleted": {
                const subscription =
                    event.data.object as Stripe.Subscription;

                await saveSubscription(subscription);
                break;
            }

            case "invoice.paid": {
                const invoice = event.data.object as Stripe.Invoice;

                // The `subscription` reference is not always present on the
                // typed Invoice in every API version, so access it defensively.
                const invoiceWithSubscription = invoice as Stripe.Invoice & {
                    subscription?: string | Stripe.Subscription | null;
                };

                if (invoiceWithSubscription.subscription) {
                    const subscriptionId =
                        typeof invoiceWithSubscription.subscription === "string"
                            ? invoiceWithSubscription.subscription
                            : invoiceWithSubscription.subscription.id;

                    await saveSubscriptionById(subscriptionId);
                }

                break;
            }

            case "invoice.payment_failed": {
                const invoice = event.data.object as Stripe.Invoice;

                console.warn(
                    "Invoice payment failed:",
                    invoice.id,
                    invoice.customer
                );

                const invoiceWithSubscription = invoice as Stripe.Invoice & {
                    subscription?: string | Stripe.Subscription | null;
                };

                if (invoiceWithSubscription.subscription) {
                    const subscriptionId =
                        typeof invoiceWithSubscription.subscription ===
                        "string"
                            ? invoiceWithSubscription.subscription
                            : invoiceWithSubscription.subscription.id;

                    // Syncs the new status (usually past_due) into Supabase.
                    await saveSubscriptionById(subscriptionId);
                }

                break;
            }

            case "charge.refunded": {
                const charge = event.data.object as Stripe.Charge;

                await handleChargeRefunded(charge);
                break;
            }

            case "charge.dispute.created": {
                const dispute = event.data.object as Stripe.Dispute;

                await handleDisputeCreated(dispute);
                break;
            }

            default:
                break;
        }

        return NextResponse.json({ received: true });
    } catch (error) {
        console.error("Stripe webhook processing error:", error);

        return NextResponse.json(
            { error: "Webhook processing failed" },
            { status: 500 }
        );
    }
}
