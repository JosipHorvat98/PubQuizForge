// file: scripts/check-pack-overrides.mjs
// Read-only: verifies migration 004 (pack_overrides) has been applied.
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

const { data, error } = await supabase
    .from("pack_overrides")
    .select("pack_id, tier, price, pdf_path, is_hidden, updated_at")
    .limit(20);

if (error) {
    console.log("pack_overrides NOT available:", error.message);
    console.log("Run supabase/migrations/004_pack_overrides.sql in Supabase.");
    process.exit(0);
}

console.log(`pack_overrides OK — rows: ${data.length}`);

for (const row of data) {
    console.log(
        `${row.pack_id} | tier=${row.tier ?? "-"} | price=${row.price ?? "-"} | hidden=${row.is_hidden}`
    );
}
