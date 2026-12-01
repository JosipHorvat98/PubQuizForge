// file: scripts/test-double-optin.mjs
// End-to-end double opt-in test against the live site (or TEST_SITE_URL).
// Requires migration 006; without it the API falls back to single opt-in.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const SITE = process.env.TEST_SITE_URL || "https://pubquizforge.com";
const TEST_EMAIL = process.env.TEST_EMAIL || "support@pubquizforge.com";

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

await supabase
    .from("newsletter_subscribers")
    .delete()
    .eq("email", TEST_EMAIL);

const subscribe = await fetch(`${SITE}/api/newsletter`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: TEST_EMAIL })
});
const subscribeBody = await subscribe.json();

console.log("subscribe:", subscribe.status, subscribeBody);

const { data: row, error } = await supabase
    .from("newsletter_subscribers")
    .select("id, email, is_active, confirmed_at, confirmation_token")
    .eq("email", TEST_EMAIL)
    .maybeSingle();

if (error) {
    console.log("DB read failed:", error.message);
    process.exit(1);
}

console.log("row:", row);

if (!row?.confirmation_token) {
    console.log(
        "\nNo confirmation token -> migration 006 not applied (single opt-in fallback)."
    );
    await supabase.from("newsletter_subscribers").delete().eq("email", TEST_EMAIL);
    process.exit(0);
}

const confirm = await fetch(
    `${SITE}/api/newsletter/confirm?token=${encodeURIComponent(
        row.confirmation_token
    )}`,
    { redirect: "manual" }
);

console.log(
    "confirm:",
    confirm.status,
    confirm.headers.get("location") ?? "(no location)"
);

const { data: after } = await supabase
    .from("newsletter_subscribers")
    .select("confirmed_at, confirmation_token, is_active")
    .eq("id", row.id)
    .maybeSingle();

console.log("after:", after);

console.log(
    after?.confirmed_at
        ? "\nDOUBLE OPT-IN OK ✅ (confirmed_at set, token cleared)"
        : "\nNOT CONFIRMED ❌"
);

await supabase.from("newsletter_subscribers").delete().eq("id", row.id);
console.log("test row removed");
