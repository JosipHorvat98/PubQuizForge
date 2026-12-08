// file: lib/download-track-core.ts
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Counts a real download for one row (pure DB logic, testable).
 * Fails softly when migration 007 has not been applied yet.
 */
export async function recordDownloadWith(
    client: SupabaseClient,
    params: { id: string; email: string }
): Promise<{ counted: boolean; downloadCount: number | null }> {
    const { data: row, error } = await client
        .from("downloads")
        .select("id, download_count, first_downloaded_at")
        .eq("id", params.id)
        .ilike("email", params.email)
        .maybeSingle();

    if (error || !row) {
        return { counted: false, downloadCount: null };
    }

    const now = new Date().toISOString();
    const downloadCount = Number(row.download_count ?? 0) + 1;

    const { error: updateError } = await client
        .from("downloads")
        .update({
            download_count: downloadCount,
            first_downloaded_at: row.first_downloaded_at ?? now,
            last_downloaded_at: now
        })
        .eq("id", params.id);

    if (updateError) {
        return { counted: false, downloadCount: null };
    }

    return { counted: true, downloadCount };
}
