// file: scripts/test-resend.mjs
// Sends a test email via Resend using credentials from .env.local.
// Usage: node scripts/test-resend.mjs [recipient]
import { readFileSync, existsSync } from "node:fs";
import { Resend } from "resend";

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
const apiKey = env.RESEND_API_KEY;
const from = env.EMAIL_FROM || "PubQuizForge <onboarding@resend.dev>";
const to = process.argv[2] || env.PUBLISHER_EMAIL;

if (!apiKey) {
  console.error("RESEND_API_KEY is missing in .env.local");
  process.exit(1);
}

if (!to) {
  console.error("No recipient. Pass an email or set PUBLISHER_EMAIL.");
  process.exit(1);
}

const resend = new Resend(apiKey);
console.log(`Sending from: ${from}`);
console.log(`Sending to:   ${to}`);

try {
  const { data, error } = await resend.emails.send({
    from,
    to,
    subject: "PubQuizForge test email ✅",
    html: "<h2>Test email from PubQuizForge</h2><p>If you can read this, Resend is configured correctly and can deliver to this address.</p>"
  });

  if (error) {
    console.error("ERROR:", error);
    process.exit(2);
  }

  console.log("SUCCESS — email sent. Resend id:", data?.id);
} catch (error) {
  console.error("ERROR:", error);
  process.exit(2);
}