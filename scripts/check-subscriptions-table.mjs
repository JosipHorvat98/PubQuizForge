// file: scripts/check-subscriptions-table.mjs
// Verifies the webhook's upsert path: requires a UNIQUE constraint on
// stripe_subscription_id. Inserts a dummy row, then removes it.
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

const { data: users } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1
});
const userId = users?.users?.[0]?.id;

if (!userId) {
    console.error("No users found; cannot test the upsert.");
    process.exit(1);
}

const dummyId = "sub_constraint_check";

const row = {
    user_id: userId,
    email: "constraint-check@example.com",
    stripe_customer_id: "cus_constraint_check",
    stripe_subscription_id: dummyId,
    plan_id: "bronze",
    status: "canceled",
    cancel_at_period_end: false,
    current_period_end: null,
    updated_at: new Date().toISOString()
};

const { error } = await supabase
    .from("subscriptions")
    .upsert(row, { onConflict: "stripe_subscription_id" });

if (error) {
    console.log("UPSERT FAILED:", error.message);
    console.log("Code:", error.code, "Details:", error.details);
} else {
    console.log("UPSERT OK — unique constraint on stripe_subscription_id exists.");

    const { error: deleteError } = await supabase
        .from("subscriptions")
        .delete()
        .eq("stripe_subscription_id", dummyId);

    console.log(
        deleteError
            ? `Cleanup failed: ${deleteError.message}`
            : "Dummy row removed."
    );
}
