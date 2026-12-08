// file: app/api/admin/orders/refund/route.ts
import Stripe from "stripe";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { revokeDownloadsForSession } from "@/lib/refunds";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    let adminEmail = "";

    try {
        const admin = await requireAdmin();
        adminEmail = admin.email ?? "";
    } catch {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const secretKey = process.env.STRIPE_SECRET_KEY;

    if (!secretKey) {
        return NextResponse.json(
            { error: "Missing STRIPE_SECRET_KEY" },
            { status: 500 }
        );
    }

    const body = (await request.json().catch(() => ({}))) as {
        downloadId?: string;
    };
    const downloadId = (body.downloadId ?? "").trim();
    const sessionId = downloadId.split(":")[0] ?? "";

    if (!downloadId || !sessionId.startsWith("cs_")) {
        return NextResponse.json(
            {
                error:
                    "This item cannot be refunded automatically (no card payment attached)."
            },
            { status: 400 }
        );
    }

    try {
        const stripe = new Stripe(secretKey);

        const session = await stripe.checkout.sessions.retrieve(sessionId, {
            expand: ["payment_intent"]
        });

        const paymentIntent = session.payment_intent;
        const paymentIntentId =
            typeof paymentIntent === "string"
                ? paymentIntent
                : paymentIntent?.id ?? null;

        if (!paymentIntentId) {
            return NextResponse.json(
                { error: "No card payment found for this order." },
                { status: 400 }
            );
        }

        const refund = await stripe.refunds.create({
            payment_intent: paymentIntentId
        });

        const revoked = await revokeDownloadsForSession(sessionId);

        await logAdminAction({
            adminEmail,
            action: "admin_refund_pack",
            entityType: "checkout_session",
            entityId: sessionId,
            meta: { refund: refund.id, amount: refund.amount, revoked }
        });

        return NextResponse.json({
            ok: true,
            refundId: refund.id,
            amount: refund.amount,
            revoked
        });
    } catch (error) {
        console.error("Admin refund failed:", error);

        return NextResponse.json(
            {
                error:
                    error instanceof Error ? error.message : "Refund failed"
            },
            { status: 500 }
        );
    }
}
