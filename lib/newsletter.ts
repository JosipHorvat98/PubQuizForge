// file: lib/newsletter.ts
import "server-only";
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";

export type NewsletterSubscriber = {
    id: string;
    email: string;
    is_active: boolean;
    source: string;
    created_at: string;
    unsubscribed_at: string | null;
    confirmed_at?: string | null;
    confirmation_token?: string | null;
};

export type NewsletterSubscribeResult =
    | { status: "pending"; token: string }
    | { status: "confirmed" }
    | { status: "failed" };

function newConfirmationToken(): string {
    return randomBytes(24).toString("base64url");
}

/**
 * Adds an email to the newsletter list using double opt-in.
 *
 * - New address / unconfirmed address: stores a one-time token and returns
 *   `pending` so the caller can send the confirmation email.
 * - Already confirmed: reactivates the row and returns `confirmed`.
 * - If migration 006 has not been applied yet, falls back to single opt-in.
 */
export async function subscribeNewsletter(
    email: string,
    source = "footer"
): Promise<NewsletterSubscribeResult> {
    const normalized = email.trim().toLowerCase();

    if (!normalized) {
        return { status: "failed" };
    }

    const existing = await supabaseAdmin
        .from("newsletter_subscribers")
        .select("id, is_active, confirmed_at")
        .eq("email", normalized)
        .maybeSingle();

    if (existing.error) {
        return subscribeSingleOptIn(normalized, source);
    }

    if (existing.data) {
        if (existing.data.confirmed_at) {
            const { error } = await supabaseAdmin
                .from("newsletter_subscribers")
                .update({ is_active: true, unsubscribed_at: null })
                .eq("id", existing.data.id);

            return error ? { status: "failed" } : { status: "confirmed" };
        }

        const token = newConfirmationToken();

        const { error } = await supabaseAdmin
            .from("newsletter_subscribers")
            .update({
                is_active: true,
                unsubscribed_at: null,
                confirmation_token: token,
                confirmation_sent_at: new Date().toISOString()
            })
            .eq("id", existing.data.id);

        return error ? { status: "failed" } : { status: "pending", token };
    }

    const token = newConfirmationToken();

    const { error } = await supabaseAdmin
        .from("newsletter_subscribers")
        .insert({
            email: normalized,
            source,
            confirmation_token: token,
            confirmation_sent_at: new Date().toISOString()
        });

    return error ? { status: "failed" } : { status: "pending", token };
}

/** Pre-006 behaviour: subscribe immediately, no confirmation step. */
async function subscribeSingleOptIn(
    normalizedEmail: string,
    source: string
): Promise<NewsletterSubscribeResult> {
    const { error } = await supabaseAdmin
        .from("newsletter_subscribers")
        .upsert(
            {
                email: normalizedEmail,
                source,
                is_active: true,
                unsubscribed_at: null
            },
            { onConflict: "email" }
        );

    return error ? { status: "failed" } : { status: "confirmed" };
}

/** Marks the subscription confirmed for the given one-time token. */
export async function confirmNewsletter(token: string): Promise<string | null> {
    const clean = token.trim();

    if (!clean) {
        return null;
    }

    const { data, error } = await supabaseAdmin
        .from("newsletter_subscribers")
        .select("id, email, confirmed_at")
        .eq("confirmation_token", clean)
        .maybeSingle();

    if (error || !data) {
        return null;
    }

    const { error: updateError } = await supabaseAdmin
        .from("newsletter_subscribers")
        .update({
            confirmed_at: data.confirmed_at ?? new Date().toISOString(),
            confirmation_token: null,
            is_active: true,
            unsubscribed_at: null
        })
        .eq("id", data.id);

    return updateError ? null : data.email;
}

/** Marks an address as unsubscribed (soft delete, keeps the audit trail). */
export async function unsubscribeNewsletter(email: string): Promise<boolean> {
    const normalized = email.trim().toLowerCase();

    const { error } = await supabaseAdmin
        .from("newsletter_subscribers")
        .update({ is_active: false, unsubscribed_at: new Date().toISOString() })
        .eq("email", normalized);

    return !error;
}

export async function listNewsletterSubscribers(): Promise<
    NewsletterSubscriber[]
> {
    const { data, error } = await supabaseAdmin
        .from("newsletter_subscribers")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("[newsletter] unable to list subscribers:", error.message);
        return [];
    }

    return (data ?? []) as NewsletterSubscriber[];
}

/**
 * Emails of everyone who may receive a broadcast: active AND confirmed.
 * Falls back to active-only if migration 006 has not been applied.
 */
export async function listConfirmedNewsletterRecipients(): Promise<string[]> {
    const confirmed = await supabaseAdmin
        .from("newsletter_subscribers")
        .select("email")
        .eq("is_active", true)
        .not("confirmed_at", "is", null);

    if (!confirmed.error) {
        return (confirmed.data ?? []).map((row) => row.email);
    }

    const fallback = await supabaseAdmin
        .from("newsletter_subscribers")
        .select("email")
        .eq("is_active", true);

    return (fallback.data ?? []).map((row) => row.email);
}

export async function countActiveNewsletterSubscribers(): Promise<number> {
    const confirmed = await supabaseAdmin
        .from("newsletter_subscribers")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true)
        .not("confirmed_at", "is", null);

    if (!confirmed.error) {
        return confirmed.count ?? 0;
    }

    const fallback = await supabaseAdmin
        .from("newsletter_subscribers")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true);

    if (fallback.error) {
        console.error(
            "[newsletter] unable to count subscribers:",
            fallback.error.message
        );
        return 0;
    }

    return fallback.count ?? 0;
}