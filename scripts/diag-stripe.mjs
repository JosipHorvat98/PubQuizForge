// file: scripts/diag-stripe.mjs
// Debug helper: lists Stripe customers and their subscriptions using the key in
// .env.local, to see which membership/plan Stripe sees for each email.
import { readFileSync, existsSync } from "node:fs";
import Stripe from "stripe";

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
const key = env.STRIPE_SECRET_KEY;

if (!key) {
  console.error("STRIPE_SECRET_KEY missing in .env.local");
  process.exit(1);
}

const stripe = new Stripe(key);
console.log("Stripe key prefix:", key.slice(0, 8) + "…  (sk_test vs sk_live)");

const customers = await stripe.customers.list({ limit: 100 });
console.log("customers found:", customers.data.length);

for (const c of customers.data) {
  const subs = await stripe.subscriptions.list({
    customer: c.id,
    status: "all",
    limit: 20
  });
  const active = subs.data.filter((s) =>
    ["active", "trialing", "past_due"].includes(s.status)
  );
  const planIds = subs.data.map((s) => {
    const priceId = s.items.data[0]?.price?.id ?? "";
    return `${s.status} (${s.metadata?.plan_id || s.metadata?.slug || priceId})`;
  });
  console.log(
    `${c.email ?? "(no email)"} | customer ${c.id.slice(0, 12)} | all: ${planIds.join(", ") || "none"} | active: ${active.length}`
  );
}