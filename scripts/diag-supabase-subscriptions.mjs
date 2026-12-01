// file: scripts/diag-supabase-subscriptions.mjs
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = ".env.local";
  const out = {};
  if (!existsSync(envPath)) return out;
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

const env = { ...process.env, ...loadEnvLocal() };
const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("Missing Supabase credentials in .env.local");
  process.exit(1);
}

const admin = createClient(url, key);

const { data, error } = await admin
  .from("subscriptions")
  .select("email, plan_id, status, cancel_at_period_end, updated_at")
  .order("updated_at", { ascending: false });

if (error) {
  console.error("subscriptions query error:", error.message);
  process.exit(2);
}

console.log("subscriptions rows:", data?.length ?? 0);
for (const row of data ?? []) {
  console.log(
    `${row.email} | plan: ${row.plan_id} | status: ${row.status} | cancel: ${row.cancel_at_period_end}`
  );
}

console.log("--- membership_credits ---");
const { data: credits, error: creditsError } = await admin
  .from("membership_credits")
  .select("email, plan_id, monthly_credits, credits_available, max_rollover, last_period_start")
  .order("updated_at", { ascending: false });

if (creditsError) {
  console.error("membership_credits query error:", creditsError.message);
} else {
  console.log("membership_credits rows:", credits?.length ?? 0);
  for (const row of credits ?? []) {
    console.log(
      `${row.email} | plan: ${row.plan_id} | monthly: ${row.monthly_credits} | available: ${row.credits_available} | rollover: ${row.max_rollover}`
    );
  }
}