// file: lib/email.ts
// Transactional email via Resend. Every send is best-effort and no-ops when the
// RESEND_API_KEY is not configured, so the app keeps working before setup.
import "server-only";
import { Resend } from "resend";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { Pack } from "@/data/site";
import { unsubscribeUrl } from "@/lib/unsubscribe";

const RESEND_API_KEY = process.env.RESEND_API_KEY ?? "";
const EMAIL_FROM =
    process.env.EMAIL_FROM || "PubQuizForge <onboarding@resend.dev>";
const PUBLISHER_EMAIL = (process.env.PUBLISHER_EMAIL ?? "").trim().toLowerCase();
const STORAGE_BUCKET = process.env.PACK_STORAGE_BUCKET || "pack-pdfs";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export type CustomQuestionSubmission = {
    name: string;
    email: string;
    theme: string;
    questionCount: number;
    details: string | null;
};

function resendOrNull(): Resend | null {
    if (!RESEND_API_KEY) {
        console.warn(
            "[email] RESEND_API_KEY is not set; skipping email send."
        );
        return null;
    }

    return new Resend(RESEND_API_KEY);
}

function objectNameFromPdfPath(pdfPath?: string | null): string | null {
    if (!pdfPath) {
        return null;
    }

    const base = pdfPath.split("/").pop();

    return base && base.toLowerCase().endsWith(".pdf") ? base : null;
}

function formatEuroCents(cents: number | null): string | null {
    if (cents === null || cents === undefined) {
        return null;
    }

    return `€${(cents / 100).toFixed(2)}`;
}

async function downloadPdfAttachments(
    packs: Pack[]
): Promise<Array<{ filename: string; content: Buffer }>> {
    const attachments = [];

    for (const pack of packs) {
        const objectName = objectNameFromPdfPath(pack.pdfPath);

        if (!objectName) {
            continue;
        }

        try {
            const { data, error } = await supabaseAdmin.storage
                .from(STORAGE_BUCKET)
                .download(objectName);

            if (error || !data) {
                console.warn(`[email] cannot download ${objectName}:`, error?.message);
                continue;
            }

            attachments.push({
                filename: objectName,
                content: Buffer.from(await data.arrayBuffer())
            });
        } catch (error) {
            console.error(`[email] unable to attach ${objectName}:`, error);
        }
    }

    return attachments;
}
/**
 * Sends the purchased pack PDFs (from the private Storage bucket) to the buyer
 * together with an order summary and the Stripe receipt link.
 */
export async function sendPackPurchaseEmail(opts: {
    to: string;
    packs: Pack[];
    amountTotalCents: number | null;
    receiptUrl?: string | null;
}): Promise<void> {
    const resend = resendOrNull();

    if (!resend) {
        return;
    }

    const attachments = await downloadPdfAttachments(opts.packs);

    const itemsHtml = opts.packs
        .map((pack) => `<li>${pack.title}</li>`)
        .join("");

    const total = formatEuroCents(opts.amountTotalCents);
    const receiptHtml = opts.receiptUrl
        ? `<p>Your receipt: <a href="${opts.receiptUrl}">View receipt</a></p>`
        : "";

    const html = [
        `<h2>Thanks for your order!</h2>`,
        `<p>Your question packs are attached as PDFs (also downloadable any time from your <a href="${SITE_URL}/downloads">downloads</a> page).</p>`,
        `<h3>Order summary</h3>`,
        `<ul>${itemsHtml}</ul>`,
        total ? `<p><strong>Total: ${total}</strong></p>` : "",
        receiptHtml,
        `<p>Happy quizzing! — PubQuizForge</p>`
    ]
        .filter(Boolean)
        .join("\n");

    await resend.emails.send({
        from: EMAIL_FROM,
        to: [opts.to],
        subject: "Your PubQuizForge order",
        html,
        attachments
    });
}

/** Confirmation for a new membership subscription (no PDF attachments). */
export async function sendMembershipConfirmationEmail(opts: {
    to: string;
    planName: string;
}): Promise<void> {
    const resend = resendOrNull();

    if (!resend) {
        return;
    }

    const html = [
        `<h2>Welcome to ${opts.planName}!</h2>`,
        `<p>Your membership is active. Use your pack credits on the <a href="${SITE_URL}/memberships">membership page</a> and download packs at any time from your <a href="${SITE_URL}/downloads">downloads</a>.</p>`,
        `<p>Happy quizzing! — PubQuizForge</p>`
    ].join("\n");

    await resend.emails.send({
        from: EMAIL_FROM,
        to: [opts.to],
        subject: `Welcome to ${opts.planName}`,
        html
    });
}

/** Notifies the publisher (you) about a custom question request. */
export async function sendCustomQuestionEmail(
    submission: CustomQuestionSubmission
): Promise<void> {
    const resend = resendOrNull();

    if (!resend) {
        return;
    }

    if (!PUBLISHER_EMAIL) {
        console.warn(
            "[email] PUBLISHER_EMAIL is not set; custom-question email not sent."
        );
        return;
    }

    const html = [
        `<h2>New custom question request</h2>`,
        `<p><strong>Name:</strong> ${submission.name}</p>`,
        `<p><strong>Email:</strong> ${submission.email}</p>`,
        `<p><strong>Theme:</strong> ${submission.theme}</p>`,
        `<p><strong>Question count:</strong> ${submission.questionCount}</p>`,
        submission.details
            ? `<p><strong>Details:</strong><br/>${submission.details.replace(/\n/g, "<br/>")}</p>`
            : "",
        `<hr/>`,
        `<p>Reply directly to this email or use the reply-to address to contact the customer.</p>`
    ]
        .filter(Boolean)
        .join("\n");

    await resend.emails.send({
        from: EMAIL_FROM,
        to: [PUBLISHER_EMAIL],
        replyTo: submission.email,
        subject: `New custom question request from ${submission.name}`,
        html
    });
}

/** Optional confirmation sent back to whoever submitted a custom question. */
export async function sendCustomQuestionConfirmationEmail(
    submission: CustomQuestionSubmission
): Promise<void> {
    const resend = resendOrNull();

    if (!resend) {
        return;
    }

    const html = [
        `<h2>We received your request!</h2>`,
        `<p>Hi ${submission.name},</p>`,
        `<p>Thanks for your custom question request (<strong>${submission.theme}</strong>). We'll get back to you at <strong>${submission.email}</strong> as soon as it's ready.</p>`,
        `<p>— PubQuizForge</p>`
    ].join("\n");

    await resend.emails.send({
        from: EMAIL_FROM,
        to: [submission.email],
        subject: "We received your custom question request",
        html
    });
}

export type ContactMessageSubmission = {
    name: string;
    email: string;
    subject: string;
    message: string;
};

/** Optional confirmation sent to a new newsletter subscriber. */
export async function sendNewsletterConfirmationEmail(to: string): Promise<void> {
    const resend = resendOrNull();

    if (!resend) {
        return;
    }

    const html = [
        `<h2>You're on the list!</h2>`,
        `<p>Thanks for subscribing to the PubQuizForge newsletter.</p>`,
        `<p>You'll hear about new packs, member offers and quiz-night tips — no spam, and you can unsubscribe at any time.</p>`,
        `<p>Happy quizzing! — PubQuizForge</p>`
    ].join("\n");

    const unsubscribe = unsubscribeUrl(to);

    await resend.emails.send({
        from: EMAIL_FROM,
        to: [to],
        ...(PUBLISHER_EMAIL ? { replyTo: PUBLISHER_EMAIL } : {}),
        subject: "You're subscribed to PubQuizForge",
        html: html + unsubscribeFooter(unsubscribe),
        headers: {
            "List-Unsubscribe": `<${unsubscribe}>`
        }
    });
}

/**
 * Double opt-in: asks the subscriber to confirm before joining the list.
 * Resend resolves `{ error }` instead of throwing, so it is checked explicitly.
 */
export async function sendNewsletterDoubleOptInEmail(opts: {
    to: string;
    token: string;
}): Promise<void> {
    const resend = resendOrNull();

    if (!resend) {
        return;
    }

    const confirmUrl = `${SITE_URL}/api/newsletter/confirm?token=${encodeURIComponent(
        opts.token
    )}`;

    const html = [
        `<h2>One click to confirm</h2>`,
        `<p>Please confirm you want to receive the PubQuizForge newsletter.</p>`,
        `<p><a href="${confirmUrl}" style="display:inline-block;background:#f5c842;color:#111;padding:12px 20px;border-radius:8px;font-weight:700;text-decoration:none;">Confirm subscription</a></p>`,
        `<p style="color:#888;font-size:12px;">If you did not request this, you can ignore this email — nothing else will be sent to you.</p>`
    ].join("\n");

    const { error } = await resend.emails.send({
        from: EMAIL_FROM,
        to: [opts.to],
        ...(PUBLISHER_EMAIL ? { replyTo: PUBLISHER_EMAIL } : {}),
        subject: "Confirm your PubQuizForge newsletter subscription",
        html
    });

    if (error) {
        console.error("Newsletter double opt-in email failed:", error);
    }
}

export type NewsletterBroadcastResult = {
    sent: number;
    failed: number;
    errors: string[];
};

function unsubscribeFooter(url: string): string {
    return `<p style="font-size:12px;color:#888;margin-top:24px;">Don't want these emails? <a href="${url}">Unsubscribe</a>.</p>`;
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Converts a plain-text newsletter message into a simple, safe HTML email.
 * Line breaks are preserved and all input is HTML-escaped, so the admin can
 * type normal text instead of hand-writing HTML.
 */
export function newsletterTextToHtml(text: string): string {
    const paragraphs = text
        .replace(/\r\n/g, "\n")
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .filter(Boolean)
        .map(
            (block) =>
                `<p style="margin:0 0 16px;">${escapeHtml(block).replace(
                    /\n/g,
                    "<br/>"
                )}</p>`
        )
        .join("");

    return [
        `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#111818;">`,
        paragraphs,
        `<hr style="border:none;border-top:1px solid #e5e5e5;margin:24px 0;" />`,
        `<p style="font-size:12px;color:#888;">You are receiving this email because you subscribed to the PubQuizForge newsletter.</p>`,
        `</div>`
    ].join("");
}

type NewsletterSendOutcome =
    | { ok: true; email: string }
    | { ok: false; email: string; message: string };

/**
 * Broadcasts a newsletter edition to every active subscriber via Resend, one
 * email per recipient so a single bad address never blocks the rest.
 *
 * Resend's SDK does NOT throw on delivery errors — it resolves with
 * `{ data, error }` — so each response is inspected explicitly and the caller
 * gets accurate sent/failed counts instead of a false "success".
 */
export async function sendNewsletterBroadcastEmail(opts: {
    to: string[];
    subject: string;
    html: string;
}): Promise<NewsletterBroadcastResult> {
    const resend = resendOrNull();

    if (!resend) {
        throw new Error(
            "Email is not configured: RESEND_API_KEY is missing on the server."
        );
    }

    const recipients = Array.from(
        new Set(
            opts.to.map((email) => email.trim().toLowerCase()).filter(Boolean)
        )
    );

    const result: NewsletterBroadcastResult = {
        sent: 0,
        failed: 0,
        errors: []
    };

    // Send in small parallel chunks: fast, but gentle on the API/rate limits.
    const CHUNK_SIZE = 8;

    for (let index = 0; index < recipients.length; index += CHUNK_SIZE) {
        const chunk = recipients.slice(index, index + CHUNK_SIZE);

        const settled = await Promise.all<NewsletterSendOutcome>(
            chunk.map(async (email): Promise<NewsletterSendOutcome> => {
                try {
                    const unsubscribe = unsubscribeUrl(email);

                    const { error } = await resend.emails.send({
                        from: EMAIL_FROM,
                        to: [email],
                        ...(PUBLISHER_EMAIL
                            ? { replyTo: PUBLISHER_EMAIL }
                            : {}),
                        subject: opts.subject,
                        html: opts.html + unsubscribeFooter(unsubscribe),
                        headers: {
                            "List-Unsubscribe": `<${unsubscribe}>`
                        }
                    });

                    return error
                        ? { ok: false, email, message: error.message }
                        : { ok: true, email };
                } catch (caught) {
                    return {
                        ok: false,
                        email,
                        message:
                            caught instanceof Error
                                ? caught.message
                                : "Unknown error"
                    };
                }
            })
        );

        for (const entry of settled) {
            if (entry.ok) {
                result.sent += 1;
            } else {
                result.failed += 1;

                if (result.errors.length < 5) {
                    result.errors.push(`${entry.email}: ${entry.message}`);
                }
            }
        }
    }

    return result;
}

/** Notifies the publisher (you) about a contact form message. */
export async function sendContactMessageEmail(
    submission: ContactMessageSubmission
): Promise<void> {
    const resend = resendOrNull();

    if (!resend) {
        return;
    }

    if (!PUBLISHER_EMAIL) {
        console.warn(
            "[email] PUBLISHER_EMAIL is not set; contact email not sent."
        );
        return;
    }

    const html = [
        `<h2>New contact message</h2>`,
        `<p><strong>Name:</strong> ${submission.name}</p>`,
        `<p><strong>Email:</strong> ${submission.email}</p>`,
        `<p><strong>Subject:</strong> ${submission.subject}</p>`,
        `<p><strong>Message:</strong><br/>${submission.message.replace(
            /\n/g,
            "<br/>"
        )}</p>`,
        `<hr/>`,
        `<p>Reply directly to this email or use the reply-to address to contact the sender.</p>`
    ].join("\n");

    await resend.emails.send({
        from: EMAIL_FROM,
        to: [PUBLISHER_EMAIL],
        replyTo: submission.email,
        subject: `New contact message from ${submission.name}: ${submission.subject}`,
        html
    });
}
