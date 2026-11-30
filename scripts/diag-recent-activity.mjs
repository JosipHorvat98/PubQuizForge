// file: scripts/diag-recent-activity.mjs
// Read-only: last rows written by the Stripe webhook.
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

const { data: downloads, error: downloadsError } = await supabase
    .from("downloads")
    .select("id, email, type, source, pack_slug, created_at")
    .order("created_at", { ascending: false })
    .limit(10);

console.log("--- downloads (last 10) ---");
console.log(downloadsError?.message ?? JSON.stringify(downloads, null, 2));

const { data: subs, error: subsError } = await supabase
    .from("subscriptions")
    .select(
        "email, plan_id, status, cancel_at_period_end, current_period_end, updated_at, stripe_subscription_id"
    )
    .order("updated_at", { ascending: false })
    .limit(10);

console.log("\n--- subscriptions (last 10) ---");
console.log(subsError?.message ?? JSON.stringify(subs, null, 2));

const { data: credits, error: creditsError } = await supabase
    .from("membership_credits")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(10);

console.log("\n--- membership_credits (last 10) ---");
console.log(creditsError?.message ?? JSON.stringify(credits, null, 2));
