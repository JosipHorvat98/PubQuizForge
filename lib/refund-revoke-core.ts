// file: lib/refund-revoke-core.ts
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Pure DB logic for refund revocation (no `server-only`, so it can be unit
 * tested from a Node script with a service-role client).
 */
export async function revokeDownloadsForSessionWith(
    client: SupabaseClient,
    sessionId: string
): Promise<number> {
    const { error, count } = await client
        .from("downloads")
        .delete({ count: "exact" })
        .like("id", `${sessionId}:%`)
        .eq("type", "pack");

    if (error) {
        throw new Error(`Unable to revoke downloads: ${error.message}`);
    }

    return count ?? 0;
}
