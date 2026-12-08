// file: scripts/test-refund-revoke.mjs
// Verifies the refund revocation DB logic without Stripe:
// inserts a fake download row for a fake session, revokes it, checks deletion.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { revokeDownloadsForSessionWith } from "../lib/refund-revoke-core.ts";

function loadEnv(path) {
    const env = {};

    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);

        if (!match) {
            continue;
        }

        env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, "");
    }

    return env;
}

const env = loadEnv(".env.local");
process.env.NEXT_PUBLIC_SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
process.env.NEXT_PUBLIC_SITE_URL = env.NEXT_PUBLIC_SITE_URL;

const supabase = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
);

const fakeSession = "cs_test_refundcheck";
const rowId = `${fakeSession}:general-knowledge-vol-1`;

await supabase.from("downloads").delete().eq("id", rowId);

const { error: insertError } = await supabase.from("downloads").insert({
    id: rowId,
    title: "Refund check",
    email: "refund-check@example.com",
    type: "pack",
    source: "purchase",
    pack_slug: "general-knowledge-vol-1",
    download_url: null
});

if (insertError) {
    console.error("Insert failed:", insertError.message);
    process.exit(1);
}

console.log(`Inserted fake download row: ${rowId}`);

const revoked = await revokeDownloadsForSessionWith(supabase, fakeSession);

console.log(`revokeDownloadsForSession deleted ${revoked} row(s)`);

const { data: remaining } = await supabase
    .from("downloads")
    .select("id")
    .eq("id", rowId);

const ok = revoked === 1 && (remaining?.length ?? 0) === 0;

console.log(ok ? "REFUND REVOKE OK ✅" : "REFUND REVOKE FAILED ❌");

await supabase.from("downloads").delete().eq("id", rowId);

process.exit(ok ? 0 : 1);
