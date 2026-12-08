// file: lib/refunds.ts
import "server-only";
import { revokeDownloadsForSessionWith } from "@/lib/refund-revoke-core";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Refund policy:
 *  - Full refund of a pack purchase revokes access (download rows for that
 *    Stripe Checkout session are removed).
 *  - Partial refunds keep access.
 *  - Set REFUND_REVOKES_ACCESS=false to keep access after full refunds too.
 */
export const REFUND_REVOKES_ACCESS =
    process.env.REFUND_REVOKES_ACCESS !== "false";

/** Deletes the pack download rows created for one Checkout session. */
export async function revokeDownloadsForSession(
    sessionId: string
): Promise<number> {
    return revokeDownloadsForSessionWith(supabaseAdmin, sessionId);
}

