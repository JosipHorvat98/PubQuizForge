// file: scripts/check-launch-db.mjs
// Read-only: verifies migrations 005 (checkout_consents) and 006 (double opt-in).
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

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

const consents = await supabase
    .from("checkout_consents")
    .select("id", { count: "exact", head: true });

console.log(
    consents.error
        ? `005 checkout_consents: MISSING (${consents.error.message})`
        : `005 checkout_consents: OK (rows: ${consents.count ?? 0})`
);

const optIn = await supabase
    .from("newsletter_subscribers")
    .select("confirmed_at, confirmation_token, confirmation_sent_at")
    .limit(1);

console.log(
    optIn.error
        ? `006 double opt-in columns: MISSING (${optIn.error.message})`
        : "006 double opt-in columns: OK"
);

const tracking = await supabase
    .from("downloads")
    .select("download_count, first_downloaded_at, last_downloaded_at")
    .limit(1);

console.log(
    tracking.error
        ? `007 download tracking columns: MISSING (${tracking.error.message})`
        : "007 download tracking columns: OK"
);
