// file: scripts/test-download-tracking.mjs
// Verifies download counting (needs migration 007).
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { recordDownloadWith } from "../lib/download-track-core.ts";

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
const supabase = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
);

const TEST_EMAIL = "track-check@example.com";
const fakeSession = "cs_test_trackcheck";
const rowId = `${fakeSession}:general-knowledge-vol-1`;

await supabase.from("downloads").delete().eq("id", rowId);

const { error: insertError } = await supabase.from("downloads").insert({
    id: rowId,
    title: "Tracking check",
    email: TEST_EMAIL,
    type: "pack",
    source: "purchase",
    pack_slug: "general-knowledge-vol-1",
    download_url: null
});

if (insertError) {
    console.error("Insert failed:", insertError.message);
    process.exit(1);
}

const first = await recordDownloadWith(supabase, {
    id: rowId,
    email: TEST_EMAIL
});
const second = await recordDownloadWith(supabase, {
    id: rowId,
    email: TEST_EMAIL
});

const { data: row } = await supabase
    .from("downloads")
    .select("download_count, first_downloaded_at, last_downloaded_at")
    .eq("id", rowId)
    .maybeSingle();

console.log("first call:", first);
console.log("second call:", second);
console.log("row:", row);

if (!row || row.download_count === undefined) {
    console.log(
        "\nMigration 007 not applied — run supabase/migrations/007_download_tracking.sql"
    );
} else {
    const ok =
        row.download_count === 2 &&
        Boolean(row.first_downloaded_at) &&
        Boolean(row.last_downloaded_at);

    console.log(ok ? "\nDOWNLOAD TRACKING OK ✅" : "\nDOWNLOAD TRACKING FAILED ❌");
}

await supabase.from("downloads").delete().eq("id", rowId);
console.log("test row removed");
