// file: scripts/check-launch-features.mjs
// Verifies launch hardening: honeypot did not persist, consent table state.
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

const { data: honeypot } = await supabase
    .from("newsletter_subscribers")
    .select("id, email, created_at")
    .eq("email", "honeypot-test@example.com");

console.log(
    `Honeypot subscriber rows: ${honeypot?.length ?? 0} (expected 0)`
);

const { data: consents, error: consentsError } = await supabase
    .from("checkout_consents")
    .select("session_id, email, kind, consent_version, accepted_at")
    .order("accepted_at", { ascending: false })
    .limit(5);

if (consentsError) {
    console.log(`checkout_consents: NOT available (${consentsError.message})`);
    console.log("Run supabase/migrations/005_checkout_consents.sql.");
} else {
    console.log(`checkout_consents rows: ${consents.length}`);
    console.log(JSON.stringify(consents, null, 2));
}
