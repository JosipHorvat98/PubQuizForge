// file: app/api/newsletter/route.ts
import { NextResponse } from "next/server";
import { subscribeNewsletter } from "@/lib/newsletter";
import {
    sendNewsletterConfirmationEmail,
    sendNewsletterDoubleOptInEmail
} from "@/lib/email";
import { checkRateLimit, isHoneypotTripped } from "@/lib/rate-limit";

export async function POST(request: Request) {
    try {
        const body = (await request.json()) as {
            email?: string;
            honeypot?: string;
        };

        if (isHoneypotTripped(body.honeypot)) {
            return NextResponse.json({ success: true });
        }

        const limited = checkRateLimit(request, "newsletter", {
            limit: 5,
            windowMs: 60_000
        });

        if (!limited.allowed) {
            return NextResponse.json(
                { error: "Too many attempts. Please try again shortly." },
                {
                    status: 429,
                    headers: {
                        "Retry-After": String(limited.retryAfterSeconds)
                    }
                }
            );
        }

        const email = (body.email ?? "").trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json(
                { error: "Please enter a valid email address" },
                { status: 400 }
            );
        }

        const result = await subscribeNewsletter(email, "footer");

        if (result.status === "failed") {
            throw new Error("Database insert failed");
        }

        if (result.status === "pending") {
            // Double opt-in: confirmation link must be clicked first.
            try {
                await sendNewsletterDoubleOptInEmail({
                    to: email,
                    token: result.token
                });
            } catch (error) {
                console.error("Newsletter confirmation email failed:", error);
            }

            return NextResponse.json({ success: true, pending: true });
        }

        // Already confirmed (or single opt-in fallback): welcome email.
        try {
            await sendNewsletterConfirmationEmail(email);
        } catch (error) {
            console.error("Newsletter confirmation email failed:", error);
        }

        return NextResponse.json({ success: true, pending: false });
    } catch (error) {
        console.error("Newsletter subscribe error:", error);

        return NextResponse.json(
            { error: "Unable to subscribe. Please try again." },
            { status: 500 }
        );
    }
}
